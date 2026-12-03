import prisma, { basePrisma, notifyRoles, notifyUsers } from "./prismaClient";
import { missingRequirements } from "./pipeline";
import { APRES_VALIDATION } from "./validation";

// Travail en parallèle : dès que le secrétariat ouvre un dossier, chaque service peut commencer sa part
// sans attendre l'étape. Chaque service a sa ligne (à faire, en cours, fait) ; quand un service termine,
// les autres sont prévenus. Seul l'argent reste verrouillé : rien n'est payé avant la validation CAMCIS.

export type TravailDef = { cle: string; label: string; service: string; icon: string; roles: string[]; ancre: string; aide: string };

export const TRAVAUX: TravailDef[] = [
  { cle: "SECRETARIAT", label: "Ouverture et pièces", service: "Secrétariat", icon: "bi-folder-plus", roles: ["secretariat", "secretaire"], ancre: "#pieces",
    aide: "BL, facture commerciale, transmission au GUCE" },
  { cle: "GUCE", label: "Formalités GUCE", service: "GUCE", icon: "bi-globe2", roles: ["guce"], ancre: "#avance",
    aide: "Assurance, BESC, RVC" },
  { cle: "VALIDATION", label: "Déclaration CAMCIS", service: "Validation", icon: "bi-patch-check", roles: ["validation", "validation_role"], ancre: "#avance",
    aide: "N° CAMCIS, circuit, GN, DAU : libère les bons et factures en attente" },
  { cle: "ACCONAGE", label: "Acconage", service: "Acconage", icon: "bi-box-seam", roles: ["acconage"], ancre: "#bons",
    aide: "Bon provisoire et bon réel d'acconage" },
  { cle: "ENLEVEMENT", label: "Enlèvement", service: "Enlèvement", icon: "bi-truck", roles: ["enlevement"], ancre: "#bons",
    aide: "Bon provisoire et bon réel d'enlèvement" },
  { cle: "CONTENEURS", label: "Suivi des conteneurs", service: "Terrain", icon: "bi-geo-alt", roles: ["operationnel", "acconage", "enlevement"], ancre: "#suivi-conteneurs",
    aide: "Position chaque jour, jusqu'au retour du vide" },
  { cle: "FACTURATION", label: "Facturation", service: "Facturation", icon: "bi-receipt", roles: ["facturation", "commercial"], ancre: "#avance",
    aide: "Facture préparée (gardée jusqu'à la validation CAMCIS)" },
  { cle: "COMPTABILITE", label: "Contrôle comptable", service: "Comptabilité", icon: "bi-calculator", roles: ["comptable", "comptable_ops", "finances"], ancre: "#compte",
    aide: "Pièces du dossier contrôlées et passées" },
];
export const TRAVAIL_BY_CLE: Record<string, TravailDef> = Object.fromEntries(TRAVAUX.map((t) => [t.cle, t]));
// La direction peut marquer le travail de n'importe quel service
export const DIRECTION_TRAVAUX = ["super_admin", "pdg", "dg", "dga"];
export const ETATS_TRAVAIL: Record<string, { label: string; cls: string; icon: string }> = {
  A_FAIRE: { label: "À faire", cls: "tv-todo", icon: "bi-circle" },
  EN_COURS: { label: "En cours", cls: "tv-doing", icon: "bi-arrow-repeat" },
  FAIT: { label: "Fait", cls: "tv-done", icon: "bi-check-circle-fill" },
};
const RANG: Record<string, number> = { A_FAIRE: 0, EN_COURS: 1, FAIT: 2 };

export const peutMarquer = (role: string, cle: string) => DIRECTION_TRAVAUX.includes(role) || !!TRAVAIL_BY_CLE[cle]?.roles.includes(role);
export const clesDuRole = (role: string) => TRAVAUX.filter((t) => t.roles.includes(role)).map((t) => t.cle);
export const tousRolesTravaux = () => [...new Set(TRAVAUX.flatMap((t) => t.roles))];

// La déclaration CAMCIS du dossier est-elle validée ? (date de validation, ou dossier déjà au-delà de l'étape)
export const camcisValide = (d: { validation_at?: Date | null; pipeline_status?: string | null }) =>
  !!d.validation_at || APRES_VALIDATION.includes(String(d.pipeline_status || ""));

const nomDe = (u: any) => (u ? `${u.prenom || ""} ${u.nom || ""}`.trim() : null);

// État de départ d'un dossier déjà en cours (reprise des dossiers existants, sans rien casser)
function etatInitial(d: any, cle: string): string {
  const st = String(d.pipeline_status || "CREE");
  const ordre = ["CREE", "GUCE", "VALIDATION", "PAIEMENT_DROITS", "EN_TRAITEMENT", "BON_PROVISOIR", "BON_REEL", "FACTURATION", "CLOTURE", "ARCHIVE"];
  const i = ordre.indexOf(st);
  if (cle === "SECRETARIAT") return i > 0 ? "FAIT" : "EN_COURS";
  if (cle === "GUCE") return i > 1 ? "FAIT" : "A_FAIRE";
  if (cle === "VALIDATION") return camcisValide(d) ? "FAIT" : "A_FAIRE";
  if (cle === "FACTURATION") return i > 7 ? "FAIT" : "A_FAIRE";
  if (["ACCONAGE", "ENLEVEMENT"].includes(cle)) return i >= 7 ? "FAIT" : "A_FAIRE";
  if (cle === "COMPTABILITE") return i >= 9 ? "FAIT" : "A_FAIRE";
  return "A_FAIRE";
}

// Crée les lignes manquantes d'un dossier
export async function ensureTravaux(dossierId: number) {
  const d = await basePrisma.dossier.findUnique({ where: { id: dossierId }, select: { id: true, pipeline_status: true, validation_at: true, travaux: { select: { cle: true } } } });
  if (!d) return [];
  const have = new Set(d.travaux.map((t) => t.cle));
  const manque = TRAVAUX.filter((t) => !have.has(t.cle));
  if (manque.length) {
    await basePrisma.dossierTravail.createMany({
      data: manque.map((t) => { const etat = etatInitial(d, t.cle); return { dossier_id: d.id, cle: t.cle, etat, fait_at: etat === "FAIT" ? new Date() : null, fait_par: etat === "FAIT" ? "Reprise automatique" : null }; }),
      skipDuplicates: true,
    });
  }
  return basePrisma.dossierTravail.findMany({ where: { dossier_id: dossierId } });
}

// Au démarrage : tous les dossiers ouverts reçoivent leurs lignes de travail (une seule fois)
export async function ensureTravauxTous() {
  const sans = await basePrisma.dossier.findMany({ where: { pipeline_status: { not: "ARCHIVE" }, travaux: { none: {} } }, select: { id: true } });
  for (const d of sans) await ensureTravaux(d.id);
  if (sans.length) console.log(`[TRAVAUX] ${sans.length} dossier(s) ouverts : travail des services prêt.`);
}

export async function travauxDuDossier(dossierId: number) {
  const rows = await ensureTravaux(dossierId);
  return TRAVAUX.map((t) => ({ ...t, ...(rows.find((r) => r.cle === t.cle) || { etat: "A_FAIRE" }) })) as any[];
}

// Nouveau dossier : tous les services sont prévenus qu'ils peuvent commencer
export async function annoncerDossier(dossierId: number) {
  await ensureTravaux(dossierId);
  const d = await basePrisma.dossier.findUnique({ where: { id: dossierId }, include: { client: { select: { nom: true } } } });
  if (!d) return;
  await notifyRoles([...tousRolesTravaux(), "agent_payeur", "caisse"].filter((r) => !["secretariat", "secretaire"].includes(r)),
    `📂 Nouveau dossier ${d.numero} : vous pouvez commencer`,
    `${d.client?.nom || "Client"} · BL ${d.bl || "—"}. Chaque service avance sa part sans attendre l'étape ; les paiements attendront la validation CAMCIS.`,
    `/dossiers/${d.id}#travaux`);
}

// Change l'état du travail d'un service. auto = appelé par l'application (n'avance que vers l'avant, sans message en double)
export async function marquerTravail(dossierId: number, cle: string, etat: string, user?: any, opts: { auto?: boolean; note?: string } = {}) {
  if (!TRAVAIL_BY_CLE[cle] || !(etat in RANG)) return null;
  const rows = await ensureTravaux(dossierId);
  const cur = rows.find((r) => r.cle === cle);
  if (!cur) return null;
  if (opts.auto && RANG[etat] <= RANG[cur.etat]) return cur;
  if (cur.etat === etat && opts.note === undefined) return cur;
  const qui = nomDe(user) || (opts.auto ? "Automatique" : null);
  const data: any = { etat, updated_at: new Date() };
  if (etat === "EN_COURS" && !cur.debut_at) { data.debut_at = new Date(); data.debut_par = qui; }
  if (etat === "FAIT") { data.fait_at = new Date(); data.fait_par = qui; if (!cur.debut_at) { data.debut_at = new Date(); data.debut_par = qui; } }
  if (etat !== "FAIT") { data.fait_at = null; data.fait_par = null; }
  if (etat === "A_FAIRE") { data.debut_at = null; data.debut_par = null; }
  if (opts.note !== undefined) data.note = String(opts.note || "").trim().slice(0, 500) || null;
  const row = await prisma.dossierTravail.update({ where: { id: cur.id }, data });
  if (etat === "FAIT" && cur.etat !== "FAIT") await apresTravailFait(dossierId, cle, qui);
  return row;
}

async function apresTravailFait(dossierId: number, cle: string, qui: string | null) {
  const d = await basePrisma.dossier.findUnique({ where: { id: dossierId }, include: { travaux: true } });
  if (!d) return;
  const t = TRAVAIL_BY_CLE[cle];
  const faits = d.travaux.filter((x) => x.etat === "FAIT").length;
  const autres = TRAVAUX.filter((x) => x.cle !== cle).flatMap((x) => x.roles);
  const ids = d.created_by ? [d.created_by] : [];
  await notifyRoles([...new Set(autres)], `✅ ${t.service} a terminé · dossier ${d.numero}`,
    `${t.label}${qui ? ` (${qui})` : ""}. ${faits}/${TRAVAUX.length} services ont fini leur part.`, `/dossiers/${d.id}#travaux`);
  if (ids.length) await notifyUsers(ids, `✅ ${t.service} a terminé · dossier ${d.numero}`, `${faits}/${TRAVAUX.length} services ont fini.`, `/dossiers/${d.id}#travaux`);
  if (faits === TRAVAUX.length) {
    await notifyRoles(["pdg", "dg", "dga", "secretariat", "secretaire"], `🎉 Dossier ${d.numero} : tous les services ont terminé`,
      "Chaque service a fini sa part. Le dossier peut être clôturé dès que les conteneurs sont rendus.", `/dossiers/${d.id}`);
  }
}

// Le dossier arrive à une étape dont le travail a déjà été fait en avance : il passe tout seul à la suivante
export async function rattraper(dossierId: number) {
  const d: any = await basePrisma.dossier.findUnique({ where: { id: dossierId }, include: { files: true, documents: true, travaux: true } });
  if (!d) return;
  const fait = (cle: string) => d.travaux.some((t: any) => t.cle === cle && t.etat === "FAIT");
  if (d.pipeline_status === "GUCE" && fait("GUCE") && !missingRequirements(d, "GUCE").length) {
    await prisma.dossier.update({ where: { id: d.id }, data: { pipeline_status: "VALIDATION" } });
    return; // le changement d'étape rappelle rattraper()
  }
  if (d.pipeline_status === "VALIDATION" && d.validation_at && !missingRequirements(d, "VALIDATION").length) {
    await prisma.dossier.update({ where: { id: d.id }, data: { pipeline_status: "PAIEMENT_DROITS" } });
  }
}

// Validation CAMCIS faite : les bons et factures préparés en avance sortent de la salle d'attente
export async function libererAttente(dossierId: number, user?: any) {
  const d = await basePrisma.dossier.findUnique({ where: { id: dossierId }, select: { id: true, numero: true } });
  if (!d) return { bons: 0, factures: 0 };
  const qui = nomDe(user) || "Validation CAMCIS";
  const bons = await basePrisma.bonProvisoir.findMany({ where: { dossier_id: dossierId, etat: "ATTENTE_CAMCIS" }, select: { id: true, numero: true, montant_demande: true, urgent: true } });
  if (bons.length) {
    await prisma.bonProvisoir.updateMany({ where: { id: { in: bons.map((b) => b.id) } }, data: { etat: "EN_ATTENTE", libere_at: new Date(), libere_par: qui, reminder_at: new Date() } });
    const total = bons.reduce((s, b) => s + b.montant_demande, 0);
    const urg = bons.some((b) => b.urgent) ? "🔴 URGENT · " : "";
    await notifyRoles(["pdg", "dg", "dga", "daf", "auditeur1", "auditeur2"], `${urg}${bons.length} bon(s) à viser · dossier ${d.numero}`,
      `Déclaration CAMCIS validée : ${bons.map((b) => b.numero).join(", ")} (${Math.round(total).toLocaleString("fr-FR")} F) partent aux visas.`, "/bons/visas");
    await notifyRoles(["agent_payeur", "caisse"], `🧾 ${bons.length} bon(s) libéré(s) · dossier ${d.numero}`,
      "Validation CAMCIS faite : ces bons suivent maintenant les visas.", "/bons/provisoir/pending");
  }
  const factures = await basePrisma.document.findMany({ where: { dossier_id: dossierId, attente: "CAMCIS" }, select: { id: true, numero: true, total_ttc: true } });
  if (factures.length) {
    await prisma.document.updateMany({ where: { id: { in: factures.map((f) => f.id) } }, data: { attente: "DIRECTION" } });
    await notifyRoles(["pdg", "dg", "dga", "daf"], `🧾 Facture à approuver · dossier ${d.numero}`,
      `${factures.map((f) => `${f.numero} (${Math.round(f.total_ttc).toLocaleString("fr-FR")} F)`).join(", ")} : préparée en avance, la validation CAMCIS est faite.`, "/attente-validation");
  }
  return { bons: bons.length, factures: factures.length };
}
