import prisma from "./prismaClient";
import { CAISSE_ROLES } from "./bons";

// Discussions : services qu'on peut prévenir d'un message (tous les comptes du service sont notifiés)
export const POUR: Record<string, { label: string; roles: string[] }> = {
  caisse: { label: "Caisse", roles: [...CAISSE_ROLES] },
  facturation: { label: "Facturation", roles: ["facturation"] },
  compta: { label: "Comptabilité", roles: ["comptable", "comptable_ops"] },
  direction: { label: "Direction", roles: ["pdg", "dg", "dga", "daf"] },
  audit: { label: "Audit", roles: ["auditeur1", "auditeur2"] },
  operations: { label: "Opérations", roles: ["operationnel", "secretariat", "guce", "validation", "acconage", "enlevement"] },
  rh: { label: "RH", roles: ["rh"] },
};
export const pourLabels = (keys: string[]) => keys.filter((k) => POUR[k]).map((k) => POUR[k].label);

// Nombre de messages et dernier message de chaque fiche (cartes des listes)
export async function filResume(cible: string, ids: number[]) {
  const out: Record<number, { n: number; auteur: string; texte: string; at: Date; pour: string[] }> = {};
  if (!ids.length) return out;
  const msgs = await prisma.filMessage.findMany({
    where: { cible, cible_id: { in: ids }, deleted_at: null },
    select: { cible_id: true, texte: true, created_at: true, pour_json: true, attachments_json: true, user: { select: { nom: true, prenom: true } } },
    orderBy: { id: "asc" },
  });
  for (const m of msgs) {
    const o = out[m.cible_id] || (out[m.cible_id] = { n: 0, auteur: "", texte: "", at: m.created_at, pour: [] });
    o.n++;
    o.auteur = [m.user?.prenom, m.user?.nom].filter(Boolean).join(" ");
    o.texte = m.texte || (m.attachments_json ? "Pièce jointe" : "");
    o.at = m.created_at;
    try { o.pour = pourLabels(JSON.parse(m.pour_json || "[]")); } catch { o.pour = []; }
  }
  return out;
}
