import { basePrisma } from "./prismaClient";

// Envoi différé des actions faites hors ligne (caisse, visas, photos).
//
// Le téléphone garde l'action dans sa file d'attente, puis la renvoie au retour du réseau avec deux en-têtes :
//   X-YM-Sync: 1        la réponse est du JSON { ok, message } au lieu d'une redirection vers une page ;
//   X-YM-Op: <id>       identifiant unique de l'action. Une action déjà reçue n'est jamais rejouée :
//                       la même réponse est renvoyée (pas de double paiement si la réponse s'est perdue).
// Les formulaires existants (POST + redirection + message flash) fonctionnent ainsi sans être réécrits.

const OP_RE = /^[A-Za-z0-9_-]{8,64}$/;

export function offlineSync(req: any, res: any, next: any) {
  if (req.get("x-ym-sync") !== "1" || req.method === "GET") return next();
  const userId = req.session?.userId;
  if (!userId) return res.status(401).json({ ok: false, auth: true, message: "Session expirée : reconnectez-vous, l'action sera envoyée ensuite." });

  // Action faite sous un autre compte sur ce téléphone : elle attend que ce compte se reconnecte
  const opUid = String(req.get("x-ym-uid") || "");
  if (opUid && opUid !== String(userId)) return res.status(409).json({ ok: false, retry: true, wrongUser: true, message: "Action faite sous un autre compte : elle partira quand ce compte se reconnectera." });

  const opId = String(req.get("x-ym-op") || "");
  const hasOp = OP_RE.test(opId);
  let done = false;

  const remember = (status: number, body: any) => {
    if (!hasOp) return;
    // Seul l'essentiel est gardé (le bon complet renvoyé par certaines actions n'est pas utile au téléphone)
    const keep: any = {};
    for (const k of ["ok", "message", "recu", "redirect", "allApproved", "unchanged"]) if (body && body[k] !== undefined) keep[k] = body[k];
    basePrisma.offlineOp.update({ where: { id: opId }, data: { status, response: JSON.stringify(keep).slice(0, 2000) } }).catch(() => {});
  };
  const origJson = res.json.bind(res);
  res.json = (body: any) => {
    if (!done) { done = true; remember(res.statusCode || 200, body); }
    return origJson(body);
  };
  // Formulaire classique : la redirection devient { ok, message } à partir du message flash
  res.redirect = (a: any, b?: any) => {
    const url = typeof a === "number" ? b : a;
    const err = req.session?.error_msg || "";
    const ok = req.session?.success_msg || "";
    if (req.session) { req.session.error_msg = ""; req.session.success_msg = ""; }
    res.status(200);
    return res.json({ ok: !err, message: err || ok || "Enregistré.", redirect: url });
  };
  // Une page d'erreur rendue à la place d'une redirection
  const origRender = res.render.bind(res);
  res.render = (view: string, opts?: any, cb?: any) => {
    if (/^errors\//.test(view)) return res.json({ ok: false, message: res.statusCode === 403 ? "Accès refusé." : "Erreur du serveur : l'action n'a pas été enregistrée." });
    return origRender(view, opts, cb);
  };

  // Réponse envoyée autrement (res.send) : on garde au moins son code
  res.on("finish", () => { if (!done) { done = true; remember(res.statusCode, { ok: res.statusCode < 400, message: res.statusCode < 400 ? "Enregistré." : "Refusé par le serveur." }); } });

  if (!hasOp) return next();
  basePrisma.offlineOp.create({ data: { id: opId, user_id: userId } })
    .then(() => next())
    .catch(async () => {
      const prev = await basePrisma.offlineOp.findUnique({ where: { id: opId } }).catch(() => null);
      done = true;
      if (!prev || prev.user_id !== userId) { res.status(409); return origJson({ ok: false, retry: false, message: "Action refusée (identifiant déjà utilisé)." }); }
      if (!prev.status) {
        // Commencée il y a plus de 5 minutes sans réponse : on ne la rejoue pas à l'aveugle
        const stale = Date.now() - prev.created_at.getTime() > 5 * 60e3;
        res.status(409);
        return origJson(stale
          ? { ok: false, retry: false, message: "Cette action n'a pas abouti sur le serveur. Vérifiez la page puis refaites-la si besoin." }
          : { ok: false, retry: true, message: "Action déjà en cours d'envoi." });
      }
      let body: any = { ok: true };
      try { body = JSON.parse(prev.response || "{}"); } catch {}
      res.status(prev.status);
      return origJson({ ...body, replayed: true });
    });
}

// Les identifiants de plus de 30 jours sont oubliés
export async function purgeOfflineOps() {
  await basePrisma.offlineOp.deleteMany({ where: { created_at: { lt: new Date(Date.now() - 30 * 864e5) } } }).catch(() => {});
}
