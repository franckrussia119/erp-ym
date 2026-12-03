import prisma from "./prismaClient";
import { CATEGORIE_AVANCE, CATEGORIE_DEPENSE, NATURES, natureDe } from "./avances";

// Compte du dossier : tout ce que le dossier a réellement coûté, enregistré par le système
// (bons réels justifiés, argent de la direction, droits payés par la société). La facturation ne
// modifie pas ces montants : elle choisit seulement le montant facturé au client pour chacun.

export type Cout = { source: string; libelle: string; montant: number; date: Date | null; origine: string; lien: string | null; facturePar: "FINALE" | "DROITS" };

export async function coutsDossier(dossierId: number) {
  const d = await prisma.dossier.findUnique({
    where: { id: dossierId },
    include: {
      bons_provisoir: { where: { etat: "APPROUVE" }, include: { bon_reel: true }, orderBy: { id: "asc" } },
      documents: { where: { type: "FACTURE", etat: { notIn: ["ANNULE", "ANNULEE"] } }, include: { lines: true } },
    },
  });
  if (!d) return null;
  const couts: Cout[] = [];
  for (const b of d.bons_provisoir) {
    const r = b.bon_reel;
    if (!r || !(r.montant_reel > 0)) continue;
    let items: any[] = [];
    try { items = JSON.parse(r.items_json || "[]").filter((it: any) => Number(it.montant) > 0); } catch { items = []; }
    const date = r.created_at || b.paye_at;
    if (items.length) items.forEach((it, i) => couts.push({ source: `BR:${r.id}:${i}`, libelle: `Débours : ${it.designation || it.description || b.objet}`, montant: Number(it.montant), date, origine: `Bon ${b.numero}`, lien: `/bons/${b.id}`, facturePar: "FINALE" }));
    else couts.push({ source: `BR:${r.id}`, libelle: `Débours : ${b.objet}`, montant: r.montant_reel, date, origine: `Bon ${b.numero}`, lien: `/bons/${b.id}`, facturePar: "FINALE" });
  }
  const avances = await prisma.caisseMouvement.findMany({ where: { dossier_id: dossierId, categorie: { in: [CATEGORIE_AVANCE, CATEGORIE_DEPENSE] }, sens: "SORTIE" }, orderBy: { date: "asc" } });
  const demandes = await prisma.demande.findMany({ where: { dossier_id: dossierId, type: "AVANCE_DOSSIER" }, orderBy: { created_at: "asc" } });
  for (const m of avances) {
    const dm = demandes.find((x) => x.numero === m.reference);
    couts.push({ source: `AD:${m.id}`, libelle: dm ? dm.titre : m.libelle, montant: m.montant, date: m.date, origine: `${m.categorie === CATEGORIE_DEPENSE ? "Payé par la caisse" : "Argent de la direction"} ${m.reference || ""}`.trim(), lien: dm ? `/demandes/${dm.id}` : null, facturePar: "FINALE" });
  }
  if ((d as any).droits_paye_montant > 0 && (d as any).droits_paye_par !== "CLIENT") {
    couts.push({ source: "DR", libelle: "Droits et taxes de douane payés par la société", montant: (d as any).droits_paye_montant, date: (d as any).droits_paye_date || null, origine: "Facture 1 (droits)", lien: null, facturePar: "DROITS" });
  }

  // Montant facturé pour chaque dépense (lignes de facture liées), et ce qui est facturé en plus
  const factures = d.documents;
  const lignes = factures.flatMap((f) => f.lines.map((l) => ({ ...l, phase: f.phase, doc: f })));
  const facture = (c: Cout) => {
    const l = lignes.filter((x) => x.cout_source === c.source || (c.source === "DR" && !x.cout_source && x.phase === "DROITS"));
    return l.length ? l.reduce((t, x) => t + x.total, 0) : null;
  };
  const rows = couts.map((c) => ({ ...c, facture: facture(c) }));
  const autres = lignes.filter((x) => !x.cout_source && x.phase !== "DROITS").map((x) => ({ libelle: x.description, facture: x.total, doc: x.doc.numero, docId: x.doc.id }));
  const depense = rows.reduce((t, r) => t + r.montant, 0);
  const factureHT = factures.reduce((t, f) => t + (f.total_ht || 0), 0);
  const factureTTC = factures.reduce((t, f) => t + (f.total_ttc || 0), 0);
  const nat = (x: any) => ({ id: x.id, numero: x.numero, titre: x.titre, montant: x.montant || 0, nature: natureDe(x), label: NATURES[natureDe(x)] });
  const payes = new Set(avances.map((m) => m.reference));
  const enAttente = {
    bons: d.bons_provisoir.filter((b) => !b.bon_reel).map((b) => ({ id: b.id, numero: b.numero, objet: b.objet, montant: b.montant_demande })),
    avances: demandes.filter((x) => x.etat === "EN_ATTENTE").map(nat),
    aPayer: demandes.filter((x) => x.etat === "APPROUVEE" && natureDe(x) === "CAISSE" && !payes.has(x.numero)).map(nat),
    refusees: demandes.filter((x) => x.etat === "REFUSEE").map(nat),
  };
  return { dossier: d, couts: rows, autres, depense, factureHT, factureTTC, ecart: factureHT - depense, enAttente, factureFinale: factures.find((f) => f.phase !== "DROITS") || null };
}
