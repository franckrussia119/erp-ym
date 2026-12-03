import prisma, { basePrisma, notifyRoles, notifyUsers } from "./prismaClient";
import { marquerTravail } from "./travaux";

// Suivi des conteneurs : où est chaque conteneur, la date d'arrivée prévue (ETA), le compte à rebours
// de la franchise au port, et l'urgence du dossier dès qu'un conteneur arrive.

export const STATUTS_CTN = [
  { key: "EN_MER", label: "En mer", court: "En mer", icon: "bi-water" },
  { key: "ARRIVE_PORT", label: "Arrivé au port", court: "Au port", icon: "bi-geo-alt-fill" },
  { key: "SORTI_PORT", label: "Sorti du port", court: "Sorti", icon: "bi-box-arrow-right" },
  { key: "SUR_CAMION", label: "Sur le camion", court: "Camion", icon: "bi-truck" },
  { key: "CHEZ_CLIENT", label: "Chez le client", court: "Client", icon: "bi-house-door-fill" },
  { key: "VIDE_RETOURNE", label: "Vide retourné", court: "Rendu", icon: "bi-arrow-return-left" },
] as const;
export const STATUT_BY_KEY: Record<string, (typeof STATUTS_CTN)[number]> = Object.fromEntries(STATUTS_CTN.map((s) => [s.key, s]));
export const statutLabel = (k?: string | null) => (k && STATUT_BY_KEY[k]?.label) || "Non renseigné";
export const rangStatut = (k?: string | null) => Math.max(0, STATUTS_CTN.findIndex((s) => s.key === (k || "EN_MER")));

// Qui pointe les conteneurs (agents de terrain, secrétariat, direction)
export const SUIVI_ROLES = ["operationnel", "acconage", "enlevement", "secretariat", "secretaire", "guce", "validation", "super_admin", "pdg", "dg", "dga"];
export const SUIVI_LECTURE = [...SUIVI_ROLES, "daf", "agent_payeur", "caisse", "facturation", "comptable", "comptable_ops", "auditeur1", "auditeur2", "finances", "commercial", "validation_role"];
export const REGLAGE_ROLES = ["super_admin", "pdg", "dg", "dga"];

// Franchise au port : réglage de la société, modifiable dans Suivi des conteneurs (par défaut 10 jours)
const CLE = "franchise_jours";
let cache: { at: number; v: number } | null = null;
export async function franchiseDefaut(): Promise<number> {
  if (cache && Date.now() - cache.at < 60_000) return cache.v;
  const p = await basePrisma.parametre.findUnique({ where: { cle: CLE } }).catch(() => null);
  const v = p ? parseInt(p.valeur, 10) : NaN;
  cache = { at: Date.now(), v: v > 0 ? v : 10 };
  return cache.v;
}
export async function setFranchiseDefaut(j: number) {
  await basePrisma.parametre.upsert({ where: { cle: CLE }, create: { cle: CLE, valeur: String(j) }, update: { valeur: String(j) } });
  cache = null;
}

const JOUR = 864e5;
const minuit = (d: Date | string) => { const x = new Date(d); return new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(); };
// Nombre de jours entiers entre deux dates (calendrier, pas les heures)
export const joursEntre = (a: Date | string, b: Date | string) => Math.round((minuit(b) - minuit(a)) / JOUR);
const fmt = (d: Date | string) => new Date(d).toLocaleDateString("fr-FR", { day: "2-digit", month: "short" });

export type Rebours = { texte: string; detail?: string; niveau: "ok" | "info" | "warn" | "danger" | "done"; jours?: number };

// Compte à rebours d'un conteneur : arrivée prévue, puis franchise au port, puis retour du vide
export function rebours(ctn: any, dossier: any, franchise: number): Rebours {
  const st = ctn.statut || "EN_MER";
  const auj = new Date();
  const fr = dossier.franchise_jours || franchise;
  if (st === "EN_MER") {
    if (!dossier.eta) return { texte: "Date d'arrivée à saisir", niveau: "warn" };
    const j = joursEntre(auj, dossier.eta);
    if (j > 2) return { texte: `Arrive dans ${j} j`, detail: `Prévu le ${fmt(dossier.eta)}`, niveau: "ok", jours: j };
    if (j > 0) return { texte: `Arrive dans ${j} j`, detail: `Prévu le ${fmt(dossier.eta)} : préparez l'enlèvement`, niveau: "warn", jours: j };
    if (j === 0) return { texte: "Arrive aujourd'hui", detail: "Confirmez l'arrivée dès qu'il est au port", niveau: "warn", jours: 0 };
    return { texte: `Arrivée prévue dépassée de ${-j} j`, detail: "Confirmez s'il est arrivé, ou corrigez la date", niveau: "danger", jours: j };
  }
  if (st === "ARRIVE_PORT") {
    const depuis = ctn.arrive_at ? joursEntre(ctn.arrive_at, auj) : 0;
    const reste = fr - depuis;
    if (reste > 0) return { texte: `Franchise : reste ${reste} j`, detail: `Au port depuis ${depuis} j (franchise ${fr} j)`, niveau: "danger", jours: reste };
    if (reste === 0) return { texte: "Dernier jour de franchise", detail: `Au port depuis ${depuis} j`, niveau: "danger", jours: 0 };
    return { texte: `Surestaries : ${-reste} j`, detail: `Franchise de ${fr} j dépassée`, niveau: "danger", jours: reste };
  }
  if (st === "VIDE_RETOURNE") return { texte: "Vide retourné", detail: ctn.retour_at ? `Le ${fmt(ctn.retour_at)}` : undefined, niveau: "done" };
  const depuis = ctn.sorti_at ? joursEntre(ctn.sorti_at, auj) : 0;
  return { texte: `Vide à rendre · ${depuis} j`, detail: ctn.sorti_at ? `Sorti du port le ${fmt(ctn.sorti_at)}` : undefined, niveau: depuis > fr ? "warn" : "info", jours: depuis };
}

// Le dossier est urgent quand un de ses conteneurs est au port (la franchise court)
export const dossierUrgent = (d: any) => !!d.urgence_at || (d.conteneurs || []).some((c: any) => c.statut === "ARRIVE_PORT");
export const pointeAujourdhui = (c: any) => !!c.maj_at && joursEntre(c.maj_at, new Date()) === 0;

// Conteneurs qui empêchent l'archivage du dossier
export const nonRendus = (ctns: any[]) => ctns.filter((c) => c.statut !== "VIDE_RETOURNE");

const nomDe = (u: any) => (u ? `${u.prenom || ""} ${u.nom || ""}`.trim() : "");

// Pointage d'un ou plusieurs conteneurs du même dossier
export async function pointer(dossierId: number, ids: number[], statut: string, user: any, opts: { position?: string; note?: string; photo?: string | null; date?: Date | null; eta?: Date | null } = {}) {
  if (!STATUT_BY_KEY[statut]) return { ok: false, message: "Statut inconnu." };
  const d = await basePrisma.dossier.findUnique({ where: { id: dossierId }, include: { conteneurs: true, client: { select: { nom: true } } } });
  if (!d) return { ok: false, message: "Dossier introuvable." };
  if (d.pipeline_status === "ARCHIVE") return { ok: false, message: "Dossier archivé." };
  const cibles = d.conteneurs.filter((c) => ids.includes(c.id));
  if (!cibles.length) return { ok: false, message: "Choisissez au moins un conteneur." };
  const quand = opts.date && !isNaN(opts.date.getTime()) && opts.date.getTime() <= Date.now() + 60e3 ? opts.date : new Date();
  const qui = nomDe(user);
  const position = String(opts.position || "").trim().slice(0, 200) || null;
  const etaneuve = opts.eta && !isNaN(opts.eta.getTime()) ? opts.eta : null;
  for (const c of cibles) {
    const data: any = { statut, maj_at: new Date(), maj_par: qui, position: position ?? c.position };
    // Dates de passage : posées à la première fois, rattrapées si l'agent saute une étape
    const r = rangStatut(statut);
    if (r >= 1 && !c.arrive_at) data.arrive_at = quand;
    if (r >= 2 && !c.sorti_at) data.sorti_at = quand;
    if (r >= 4 && !c.livre_at) data.livre_at = quand;
    if (r >= 5 && !c.retour_at) data.retour_at = quand;
    if (r < 5) data.retour_at = null;
    if (r < 1) { data.arrive_at = null; data.sorti_at = null; data.livre_at = null; }
    await prisma.conteneur.update({ where: { id: c.id }, data });
    await basePrisma.conteneurSuivi.create({ data: { conteneur_id: c.id, dossier_id: d.id, statut, position, note: String(opts.note || "").trim().slice(0, 500) || null, photo: opts.photo || null, eta: etaneuve, user_id: user?.id ?? null, par: qui } });
  }
  if (etaneuve) await changerEta(d.id, etaneuve, user, "Corrigée au pointage des conteneurs");

  const apres = await basePrisma.conteneur.findMany({ where: { dossier_id: d.id } });
  const auPort = apres.some((c) => c.statut === "ARRIVE_PORT");
  const nums = cibles.map((c) => c.numero).join(", ");
  const lien = `/dossiers/${d.id}#suivi-conteneurs`;
  const terrain = ["operationnel", "acconage", "enlevement", "secretariat", "secretaire", "facturation"];
  let message = `${cibles.length} conteneur(s) : ${statutLabel(statut)}.`;

  if (statut === "ARRIVE_PORT" && !d.urgence_at) {
    // Arrivée : tout le dossier passe en urgent (bons en tête des visas et de la caisse)
    await prisma.dossier.update({ where: { id: d.id }, data: { urgence_at: new Date() } });
    const nb = await prisma.bonProvisoir.updateMany({ where: { dossier_id: d.id, etat: { in: ["EN_ATTENTE", "ATTENTE_CAMCIS", "A_MODIFIER"] }, urgent: false }, data: { urgent: true } });
    await basePrisma.tache.updateMany({ where: { dossier_id: d.id, archive: false, etat: { notIn: ["FAIT", "TERMINE"] } }, data: { deadline: new Date(Date.now() + JOUR) } });
    await notifyRoles([...terrain, "pdg", "dg", "dga", "daf", "auditeur1", "auditeur2", "agent_payeur", "caisse", "guce", "validation"],
      `🔴 URGENT · conteneur arrivé · dossier ${d.numero}`,
      `${nums} au port (${d.client?.nom || "client"}). La franchise court : tout le dossier passe en urgent${nb.count ? `, ${nb.count} bon(s) en tête des visas et de la caisse` : ""}.`, lien);
    if (d.created_by) await notifyUsers([d.created_by], `🔴 Conteneur arrivé · dossier ${d.numero}`, `${nums} au port.`, lien);
    message = `Arrivée enregistrée : le dossier passe en URGENT.`;
  } else {
    if (!auPort && d.urgence_at) await prisma.dossier.update({ where: { id: d.id }, data: { urgence_at: null } });
    const emoji = statut === "VIDE_RETOURNE" ? "↩️" : statut === "CHEZ_CLIENT" ? "🏠" : statut === "SUR_CAMION" ? "🚚" : statut === "SORTI_PORT" ? "📤" : "🚢";
    await notifyRoles(terrain, `${emoji} ${statutLabel(statut)} · dossier ${d.numero}`, `${nums}${position ? ` · ${position}` : ""}.`, lien);
  }

  // Travail « Suivi des conteneurs » : en cours, puis fait quand tout est rendu
  const tousRendus = apres.length > 0 && apres.every((c) => c.statut === "VIDE_RETOURNE");
  await marquerTravail(d.id, "CONTENEURS", tousRendus ? "FAIT" : "EN_COURS", user, { auto: true });
  if (tousRendus) {
    await notifyRoles(["comptable", "comptable_ops", "cloture", "secretariat", "pdg", "dg"], `✅ Conteneurs rendus · dossier ${d.numero}`,
      "Tous les conteneurs sont retournés vides : le dossier peut être clôturé et archivé.", `/dossiers/${d.id}`);
    message += " Tous les conteneurs sont rendus : le dossier peut être archivé.";
  }
  return { ok: true, message };
}

// Vue d'ensemble : dossiers ouverts avec des conteneurs pas encore rendus
export async function tableauSuivi() {
  const franchise = await franchiseDefaut();
  const dossiers = await basePrisma.dossier.findMany({
    where: { pipeline_status: { not: "ARCHIVE" }, conteneurs: { some: { OR: [{ statut: null }, { statut: { not: "VIDE_RETOURNE" } }] } } },
    include: { client: { select: { nom: true } }, conteneurs: { orderBy: { id: "asc" } } },
  });
  const rows = dossiers.map((d) => {
    const ctns = d.conteneurs.map((c) => ({ ...c, rebours: rebours(c, d, franchise), pointe: pointeAujourdhui(c) }));
    const urgent = dossierUrgent(d);
    const actifs = ctns.filter((c) => c.statut !== "VIDE_RETOURNE");
    const minJours = Math.min(...actifs.map((c) => (c.rebours.jours ?? 99)));
    const poids = urgent ? 0 : actifs.some((c) => c.rebours.niveau === "danger") ? 1 : actifs.some((c) => c.rebours.niveau === "warn") ? 2 : 3;
    return { ...d, ctns, urgent, actifs, aPointer: actifs.filter((c) => !c.pointe).length, poids, minJours };
  }).sort((a, b) => a.poids - b.poids || a.minJours - b.minJours || a.id - b.id);
  return { rows, franchise };
}

// Rappel du matin aux agents de terrain : conteneurs à pointer, franchises qui finissent
export async function rappelConteneurs() {
  const now = new Date();
  if (now.getHours() < 8) return;
  const jour = now.toISOString().slice(0, 10);
  const p = await basePrisma.parametre.findUnique({ where: { cle: "conteneurs_rappel" } }).catch(() => null);
  if (p?.valeur === jour) return;
  await basePrisma.parametre.upsert({ where: { cle: "conteneurs_rappel" }, create: { cle: "conteneurs_rappel", valeur: jour }, update: { valeur: jour } });
  const { rows } = await tableauSuivi();
  if (!rows.length) return;
  const nb = rows.reduce((s, r) => s + r.actifs.length, 0);
  const urg = rows.filter((r) => r.urgent);
  const pts = await pointeurs();
  const tR = `📍 ${nb} conteneur(s) à pointer aujourd'hui`, cR = `${rows.length} dossier(s) en cours${urg.length ? `, dont ${urg.length} URGENT (au port)` : ""}. Indiquez où est chaque conteneur.`;
  if (pts.length) await notifyUsers(pts, tR, cR, "/conteneurs");
  else await notifyRoles(["operationnel", "acconage", "enlevement"], tR, cR, "/conteneurs", { skipActor: false });
  const finissent = rows.flatMap((r) => r.ctns.filter((c: any) => c.statut === "ARRIVE_PORT" && (c.rebours.jours ?? 99) <= 2).map((c: any) => `${c.numero} (${r.numero})`));
  if (finissent.length) {
    await notifyRoles(["pdg", "dg", "dga", "daf", "acconage", "enlevement"], `⏳ Franchise presque finie : ${finissent.length} conteneur(s)`,
      `${finissent.slice(0, 6).join(", ")}${finissent.length > 6 ? "…" : ""}. Sortez-les du port pour éviter les surestaries.`, "/conteneurs", { skipActor: false });
  }
}

// Date d'arrivée prévue modifiée : historique (ancienne, nouvelle, qui, pourquoi) et services prévenus
export async function changerEta(dossierId: number, nouvelle: Date | null, user: any, motif?: string | null) {
  const d = await basePrisma.dossier.findUnique({ where: { id: dossierId }, select: { id: true, numero: true, eta: true, pipeline_status: true } });
  if (!d) return false;
  const jourDe = (x: Date | null) => (x ? x.toISOString().slice(0, 10) : "");
  if (jourDe(d.eta) === jourDe(nouvelle)) return false;
  const qui = `${user?.prenom || ""} ${user?.nom || ""}`.trim() || "—";
  await basePrisma.dossier.update({ where: { id: d.id }, data: { eta: nouvelle } });
  await basePrisma.etaHistorique.create({ data: { dossier_id: d.id, ancienne: d.eta, nouvelle, motif: String(motif || "").trim().slice(0, 300) || null, par: qui } });
  if (d.eta && d.pipeline_status !== "ARCHIVE") {
    const fmt = (x: Date | null) => (x ? x.toLocaleDateString("fr-FR", { day: "2-digit", month: "long" }) : "non précisée");
    await notifyRoles(["operationnel", "acconage", "enlevement", "secretariat", "secretaire", "facturation", "pdg", "dg"],
      `📅 Arrivée déplacée · ${d.numero}`, `Prévue le ${fmt(nouvelle)} au lieu du ${fmt(d.eta)}${motif ? ` (${motif})` : ""}. Par ${qui}.`, `/dossiers/${d.id}#suivi-conteneurs`).catch(() => null);
  }
  return true;
}

// ===== Agent de suivi des conteneurs : une ou deux personnes nommées par la direction =====
// Nommé(s) : eux seuls pointent (la direction reste en secours). Personne de nommé : les rôles de terrain, comme avant.
export const SECOURS = ["pdg", "dg", "dga", "super_admin"];
const CLE_PT = "conteneurs_pointeurs";
let cachePt: { at: number; v: number[] } | null = null;
export async function pointeurs(): Promise<number[]> {
  if (cachePt && Date.now() - cachePt.at < 30_000) return cachePt.v;
  const p = await basePrisma.parametre.findUnique({ where: { cle: CLE_PT } }).catch(() => null);
  let v: number[] = [];
  try { v = p ? (JSON.parse(p.valeur) as any[]).map(Number).filter((x) => x > 0) : []; } catch { v = []; }
  cachePt = { at: Date.now(), v };
  return v;
}
export async function setPointeurs(ids: number[]) {
  const v = [...new Set(ids.filter((x) => x > 0))].slice(0, 5);
  await basePrisma.parametre.upsert({ where: { cle: CLE_PT }, create: { cle: CLE_PT, valeur: JSON.stringify(v) }, update: { valeur: JSON.stringify(v) } });
  cachePt = null;
  return v;
}
export async function peutPointer(user: any): Promise<boolean> {
  if (!user) return false;
  const pts = await pointeurs();
  if (pts.length) return pts.includes(user.id) || SECOURS.includes(user.role);
  return SUIVI_ROLES.includes(user.role);
}

// Midi : conteneurs pas encore pointés aujourd'hui → l'agent de suivi et la direction sont alertés (une fois par jour)
export async function alerteMidi() {
  const now = new Date();
  if (now.getHours() < 12) return;
  const jour = now.toISOString().slice(0, 10);
  const p = await basePrisma.parametre.findUnique({ where: { cle: "conteneurs_midi" } }).catch(() => null);
  if (p?.valeur === jour) return;
  await basePrisma.parametre.upsert({ where: { cle: "conteneurs_midi" }, create: { cle: "conteneurs_midi", valeur: jour }, update: { valeur: jour } });
  const { rows } = await tableauSuivi();
  const manque = rows.reduce((s: number, r: any) => s + r.aPointer, 0);
  if (!manque) return;
  const pts = await pointeurs();
  const titre = `⚠️ ${manque} conteneur(s) pas encore pointé(s) aujourd'hui`;
  const corps = `${rows.filter((r: any) => r.aPointer).length} dossier(s) sans position du jour. Le suivi doit être fait chaque jour.`;
  if (pts.length) await notifyUsers(pts, titre, corps, "/conteneurs?f=pointer").catch(() => null);
  await notifyRoles(["pdg", "dg"], titre, corps, "/conteneurs?f=pointer", { skipActor: false }).catch(() => null);
}

// ===== État d'ensemble des conteneurs d'un dossier : une couleur partout =====
// Au port = rouge (urgent) · en mer = bleu · sorti (camion, client) = sarcelle · vide rendu au port = violet
export const ETAT_CTN: Record<string, { label: string; icon: string; cls: string }> = {
  PORT: { label: "Au port · URGENT", icon: "bi-lightning-charge-fill", cls: "ctn-port" },
  MER: { label: "En mer", icon: "bi-water", cls: "ctn-mer" },
  SORTI: { label: "Sorti du port", icon: "bi-truck", cls: "ctn-sorti" },
  RENDU: { label: "Vides rendus", icon: "bi-arrow-return-left", cls: "ctn-rendu" },
};
export function etatConteneurs(d: any, franchise = 10): null | { cle: string; label: string; icon: string; cls: string; detail: string; n: number } {
  const ctns: any[] = d?.conteneurs || [];
  if (!ctns.length) return null;
  const st = (c: any) => c.statut || "EN_MER";
  const port = ctns.filter((c) => st(c) === "ARRIVE_PORT");
  const mer = ctns.filter((c) => st(c) === "EN_MER");
  const sortis = ctns.filter((c) => ["SORTI_PORT", "SUR_CAMION", "CHEZ_CLIENT"].includes(st(c)));
  const pick = port.length ? ["PORT", port] : mer.length ? ["MER", mer] : sortis.length ? ["SORTI", sortis] : ["RENDU", ctns];
  const [cle, liste] = pick as [string, any[]];
  const r = liste.map((c) => rebours(c, d, d.franchise_jours || franchise)).sort((a, b) => (a.jours ?? 99) - (b.jours ?? 99))[0];
  const sur = `${liste.length}/${ctns.length}`;
  const detail = cle === "RENDU" ? `${ctns.length} conteneur(s) rendu(s) : le dossier peut être clôturé`
    : cle === "SORTI" ? `${sur} sorti(s) · ${r?.texte || ""}` : `${sur} · ${r?.texte || ""}`;
  return { cle, ...ETAT_CTN[cle], detail, n: ctns.length };
}
