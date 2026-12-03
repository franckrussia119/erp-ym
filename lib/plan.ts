import { basePrisma } from "./prismaClient";

// Plan comptable (SYSCOHADA révisé) : comptes rangés par classe, un compte par banque,
// et pour chaque type d'opération le compte à utiliser (modifiable par la comptabilité).

export const CLASSES: Record<string, string> = {
  "1": "Classe 1 · Ressources durables",
  "2": "Classe 2 · Actif immobilisé",
  "3": "Classe 3 · Stocks",
  "4": "Classe 4 · Tiers",
  "5": "Classe 5 · Trésorerie",
  "6": "Classe 6 · Charges",
  "7": "Classe 7 · Produits",
  "8": "Classe 8 · Autres charges et produits (HAO)",
  "9": "Classe 9 · Engagements et analytique",
};

// Comptes principaux proposés au départ (ajoutés seulement s'ils manquent : un compte déjà là garde son nom)
export const PLAN_SYSCOHADA: [string, string][] = [
  ["101", "Capital social"], ["111", "Réserve légale"], ["121", "Report à nouveau créditeur"], ["129", "Report à nouveau débiteur"],
  ["131", "Résultat net : bénéfice"], ["139", "Résultat net : perte"], ["162", "Emprunts auprès des établissements de crédit"],
  ["2441", "Matériel de bureau"], ["2444", "Mobilier de bureau"], ["2451", "Matériel automobile"], ["2443", "Matériel informatique"],
  ["401", "Fournisseurs"], ["4011", "Fournisseurs, compagnies maritimes et manutentionnaires"], ["408", "Fournisseurs, factures non parvenues"],
  ["411", "Clients"], ["418", "Clients, factures à établir"], ["419", "Clients, avances reçues"],
  ["421", "Personnel, avances et acomptes"], ["422", "Personnel, rémunérations dues"], ["431", "Sécurité sociale (CNPS)"],
  ["4431", "TVA facturée sur prestations"], ["4452", "TVA récupérable sur achats"], ["4472", "État, impôts retenus à la source"],
  ["447", "État, impôts retenus"], ["462", "Associés, comptes courants (direction)"], ["471", "Débiteurs et créditeurs divers"],
  ["4711", "Débours pour le compte des clients"], ["472", "Créances et dettes sur opérations pour le compte de tiers"],
  ["521", "Banques (à répartir)"], ["531", "Chèques postaux"], ["552", "Monnaie électronique (Mobile Money)"],
  ["571", "Caisse"], ["585", "Virements de fonds"],
  ["601", "Achats de marchandises"], ["604", "Achats stockés de matières et fournitures"], ["605", "Autres achats (eau, électricité, carburant)"],
  ["611", "Transports sur achats"], ["613", "Transports pour le compte de tiers"], ["618", "Autres frais de transport"],
  ["624", "Entretien, réparations et maintenance"], ["625", "Primes d'assurance"], ["626", "Études, recherches et documentation"],
  ["627", "Publicité, publications, relations publiques"], ["628", "Frais de télécommunications"],
  ["631", "Frais bancaires"], ["632", "Rémunérations d'intermédiaires et de conseils"], ["633", "Frais de formation du personnel"],
  ["638", "Autres charges externes"], ["641", "Impôts et taxes directs"], ["645", "Impôts et taxes indirects (droits de douane)"],
  ["658", "Charges diverses"], ["661", "Rémunérations directes du personnel"], ["664", "Charges sociales patronales"],
  ["671", "Intérêts des emprunts"], ["681", "Dotations aux amortissements"],
  ["706", "Services vendus (honoraires de transit)"], ["707", "Produits accessoires"], ["758", "Produits divers"], ["771", "Intérêts de prêts"],
  ["811", "Valeurs comptables des cessions d'immobilisations"], ["821", "Produits des cessions d'immobilisations"],
  ["891", "Impôts sur les bénéfices"],
];

// Type d'opération → compte (la comptabilité choisit le numéro dans son propre plan)
export const AFFECTATIONS: { cle: string; label: string; defaut: string; aide: string }[] = [
  { cle: "CAISSE", label: "Caisse", defaut: "571", aide: "Espèces de la caisse" },
  { cle: "BANQUE_DEFAUT", label: "Banque non précisée", defaut: "521", aide: "Opération de banque dont la banque n'est pas indiquée (à répartir)" },
  { cle: "MOBILE_MONEY", label: "Mobile Money", defaut: "552", aide: "Règlements reçus par Orange Money ou MTN MoMo" },
  { cle: "VIREMENTS", label: "Virements de fonds", defaut: "585", aide: "Passage d'argent banque ↔ caisse ou banque ↔ banque" },
  { cle: "CLIENTS", label: "Clients", defaut: "411", aide: "Factures et règlements des clients" },
  { cle: "FOURNISSEURS", label: "Fournisseurs", defaut: "401", aide: "Factures et paiements des fournisseurs" },
  { cle: "VENTES", label: "Prestations facturées", defaut: "706", aide: "Honoraires et prestations des factures" },
  { cle: "TVA_COLLECTEE", label: "TVA facturée", defaut: "4431", aide: "TVA des factures clients" },
  { cle: "TVA_DEDUCTIBLE", label: "TVA récupérable", defaut: "4452", aide: "TVA des factures fournisseurs" },
  { cle: "ACHATS", label: "Achats", defaut: "604", aide: "Commandes et factures fournisseurs" },
  { cle: "DEBOURS", label: "Débours et frais sur dossiers", defaut: "622", aide: "Bons payés et dépenses faites pour un dossier" },
  { cle: "DROITS", label: "Droits et taxes de douane payés", defaut: "622", aide: "Droits payés par la société pour le dossier d'un client" },
  { cle: "CHARGES_INTERNES", label: "Dépenses internes", defaut: "638", aide: "Dépenses de la société hors dossier" },
  { cle: "CHARGES_DIVERSES", label: "Charges diverses", defaut: "658", aide: "Autres sorties de caisse hors dossier" },
  { cle: "PRODUITS_DIVERS", label: "Produits divers", defaut: "758", aide: "Autres entrées d'argent" },
  { cle: "DIRECTION", label: "Compte courant de la direction", defaut: "462", aide: "Argent de la direction et sorties sur ordre du PDG" },
  { cle: "PERSONNEL", label: "Personnel, avances", defaut: "421", aide: "Avances et retenues des employés" },
  { cle: "FRAIS_BANCAIRES", label: "Frais bancaires", defaut: "631", aide: "Agios, commissions et frais de tenue de compte" },
];

export function typeDeCode(code: string): { type: string; sens: string } {
  const c = code.charAt(0);
  if (c === "1") return { type: "PASSIF", sens: "CREDIT" };
  if (c === "2" || c === "3" || c === "5") return { type: "ACTIF", sens: "DEBIT" };
  if (c === "6" || code.startsWith("81") || code.startsWith("83") || code.startsWith("85") || code.startsWith("87") || code.startsWith("89")) return { type: "CHARGE", sens: "DEBIT" };
  if (c === "7" || c === "8") return { type: "PRODUIT", sens: "CREDIT" };
  if (/^(40|42|43|44|46|419)/.test(code) && !/^(409|4452|421)/.test(code)) return { type: "PASSIF", sens: "CREDIT" };
  return { type: "ACTIF", sens: "DEBIT" };
}

const nomParDefaut = (code: string) => PLAN_SYSCOHADA.find(([c]) => c === code)?.[1] || AFFECTATIONS.find((a) => a.defaut === code)?.label || `Compte ${code}`;

async function societe() {
  const a = await basePrisma.user.findFirst({ where: { role: "super_admin" }, select: { societe: true } });
  return a?.societe || "YM-TRANSIT";
}

// Id du compte (créé s'il manque)
export async function compteId(db: any, code: string, nom?: string): Promise<number> {
  const x = await db.compteComptable.findUnique({ where: { code } });
  if (x) return x.id;
  const t = typeDeCode(code);
  const c = await db.compteComptable.upsert({ where: { code }, update: {}, create: { code, nom: nom || nomParDefaut(code), type: t.type, sens_normal: t.sens, societe: await societe(), actif: true } });
  return c.id;
}

let cacheAff: { t: number; v: Record<string, string> } | null = null;
export async function affectations(): Promise<Record<string, string>> {
  if (cacheAff && Date.now() - cacheAff.t < 30000) return cacheAff.v;
  const p = await basePrisma.parametre.findUnique({ where: { cle: "compta_affectations" } });
  let saved: Record<string, string> = {};
  try { saved = p ? JSON.parse(p.valeur) : {}; } catch { saved = {}; }
  const v: Record<string, string> = {};
  for (const a of AFFECTATIONS) v[a.cle] = saved[a.cle] || a.defaut;
  cacheAff = { t: Date.now(), v };
  return v;
}
export async function setAffectations(v: Record<string, string>) {
  const ok: Record<string, string> = {};
  for (const a of AFFECTATIONS) if (v[a.cle] && /^\d{2,12}$/.test(v[a.cle])) ok[a.cle] = v[a.cle];
  await basePrisma.parametre.upsert({ where: { cle: "compta_affectations" }, update: { valeur: JSON.stringify(ok) }, create: { cle: "compta_affectations", valeur: JSON.stringify(ok) } });
  cacheAff = null;
}
export async function codeDe(cle: string): Promise<string> {
  const v = await affectations();
  return v[cle] || AFFECTATIONS.find((a) => a.cle === cle)?.defaut || "471";
}
export async function compteDe(db: any, cle: string): Promise<number> {
  return compteId(db, await codeDe(cle));
}

// Banque retrouvée par son nom (créée si elle n'est pas dans la liste)
export async function banqueParNom(db: any, nom: string | null | undefined) {
  const n = String(nom || "").trim().toUpperCase();
  if (!n) return null;
  const all = await db.banque.findMany();
  const b = all.find((x: any) => x.nom.toUpperCase() === n) || all.find((x: any) => x.nom.toUpperCase().split(/[\s(]+/)[0] === n.split(/[\s(]+/)[0]);
  if (b) return b.compte_code ? b : await donnerCompte(db, b);
  const c = await db.banque.create({ data: { nom: n, ordre: all.length } });
  return donnerCompte(db, c);
}

// Compte comptable propre à chaque banque : 5211 01, 5211 02… (modifiable)
async function donnerCompte(db: any, b: any) {
  if (b.compte_code) return b;
  const pris = new Set((await db.banque.findMany({ select: { compte_code: true } })).map((x: any) => x.compte_code).filter(Boolean));
  let n = 1, code = "";
  do { code = "5211" + String(n++).padStart(2, "0"); } while (pris.has(code) || (await db.compteComptable.findUnique({ where: { code } })));
  await compteId(db, code, `Banque ${b.nom}`);
  return db.banque.update({ where: { id: b.id }, data: { compte_code: code } });
}

export async function compteBanque(db: any, banque: any): Promise<number> {
  const b = typeof banque === "number" ? await db.banque.findUnique({ where: { id: banque } }) : typeof banque === "string" ? await banqueParNom(db, banque) : banque;
  if (!b) return compteDe(db, "BANQUE_DEFAUT");
  const bb = b.compte_code ? b : await donnerCompte(db, b);
  return compteId(db, bb.compte_code, `Banque ${bb.nom}`);
}

// Démarrage : plan SYSCOHADA, compte de chaque banque, anciens numéros remplacés une seule fois
export async function ensurePlan() {
  const soc = await societe();
  const existants = new Set((await basePrisma.compteComptable.findMany({ select: { code: true } })).map((c) => c.code));
  const migre = await basePrisma.parametre.findUnique({ where: { cle: "plan_syscohada_v1" } });
  if (!migre) {
    // Anciens numéros (plan français) : renommés vers SYSCOHADA, historique conservé
    for (const [ancien, nouveau, nom] of [["445", "4431", "TVA facturée sur prestations"], ["4456", "4452", "TVA récupérable sur achats"], ["512", "521", "Banques (à répartir)"]]) {
      const a = await basePrisma.compteComptable.findUnique({ where: { code: ancien } });
      if (!a) continue;
      const n = await basePrisma.compteComptable.findUnique({ where: { code: nouveau } });
      if (!n) { await basePrisma.compteComptable.update({ where: { id: a.id }, data: { code: nouveau, nom } }); existants.delete(ancien); existants.add(nouveau); }
      else { await basePrisma.ecritureComptable.updateMany({ where: { compte_id: a.id }, data: { compte_id: n.id } }); await basePrisma.compteComptable.update({ where: { id: a.id }, data: { actif: false } }); }
    }
    // « Salaires » 641 (plan français) : en SYSCOHADA 641 = impôts et taxes ; la paie utilise déjà 661
    const c641 = await basePrisma.compteComptable.findUnique({ where: { code: "641" } });
    if (c641 && /salaire/i.test(c641.nom)) await basePrisma.compteComptable.update({ where: { id: c641.id }, data: { nom: "Impôts et taxes directs" } });
    await basePrisma.parametre.create({ data: { cle: "plan_syscohada_v1", valeur: new Date().toISOString() } });
  }
  const manquants = PLAN_SYSCOHADA.filter(([c]) => !existants.has(c));
  for (const [code, nom] of manquants) {
    const t = typeDeCode(code);
    await basePrisma.compteComptable.create({ data: { code, nom, type: t.type, sens_normal: t.sens, societe: soc, actif: true } }).catch(() => null);
  }
  for (const b of await basePrisma.banque.findMany({ where: { compte_code: null }, orderBy: [{ ordre: "asc" }, { id: "asc" }] })) await donnerCompte(basePrisma, b);
  if (manquants.length && !migre) console.log(`[PLAN] Plan comptable SYSCOHADA : ${manquants.length} compte(s) ajouté(s), un compte par banque.`);
}

// Import du plan du cabinet : une ligne par compte « numéro ; libellé » (CSV, tabulation ou espace)
export async function importerPlan(texte: string) {
  let crees = 0, maj = 0, ignores = 0;
  const soc = await societe();
  for (const brut of texte.split(/\r?\n/)) {
    const ligne = brut.trim();
    if (!ligne) continue;
    const m = ligne.match(/^"?(\d{2,12})"?\s*[;,\t|]?\s*"?(.+?)"?\s*(?:[;,\t|].*)?$/);
    if (!m) { ignores++; continue; }
    const code = m[1], nom = m[2].replace(/^[-–:\s]+/, "").trim().slice(0, 120);
    if (!nom) { ignores++; continue; }
    const x = await basePrisma.compteComptable.findUnique({ where: { code } });
    if (x) { if (x.nom !== nom || !x.actif) { await basePrisma.compteComptable.update({ where: { id: x.id }, data: { nom, actif: true } }); maj++; } }
    else { const t = typeDeCode(code); await basePrisma.compteComptable.create({ data: { code, nom, type: t.type, sens_normal: t.sens, societe: soc, actif: true } }); crees++; }
  }
  return { crees, maj, ignores };
}
