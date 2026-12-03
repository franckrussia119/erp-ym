# Agent de suivi des conteneurs et couleurs (3 décembre 2026, suite)

- Correction : la fiche d'un dossier tout juste créé affichait une erreur 500 pour le super administrateur et le service validation (formulaire CAMCIS « en avance »).

- **Agent de suivi des conteneurs** : le PDG, le DG ou le DGA nomme une ou deux personnes (Suivi des conteneurs › Agent de suivi et franchise). Elles seules pointent la position des conteneurs et corrigent l'arrivée prévue ; la direction reste en secours. Elles reçoivent le rappel de 8 h, et à midi l'agent et la direction sont alertés s'il reste des conteneurs non pointés. Sans agent nommé, tout fonctionne comme avant.
- **État des conteneurs en haut de la fiche du dossier**, avec le bouton « Pointer la position » qui ouvre directement le pointage.
- **Une couleur par étape, partout** (fiche, liste des dossiers, espace secrétariat, Suivi des conteneurs, téléphone) : bleu en mer (arrive dans X j), **rouge au port = URGENT** (franchise restante), sarcelle sorti du port (camion, client), violet vide rendu au port (dossier prêt à clôturer). Filtre « Sortis » sur la page de suivi.

# Banques, caisse et plan comptable (3 décembre 2026, suite)

- **Une banque = un compte et un journal** : chaque banque de la liste reçoit son propre compte comptable (521101, 521102…, modifiable). Nouvelle page **Banques** (comptabilité, DAF, caisse, facturation, direction) : solde de chaque banque, paiements à valider, dernières opérations. Le journal d'une banque montre le mois avec le solde ligne par ligne, la référence du relevé (rapprochement) et l'export CSV. Le comptable, le DAF ou le PDG saisit le solde d'ouverture de chaque banque (celui du relevé, à une date).
- **Client qui paie à la banque** : sur la facture, « Versement à notre banque », « Virement » ou « Chèque » demandent la banque et le n° de bordereau. La facture est réglée et l'argent entre au compte de cette banque (pas en caisse). Depuis la page Banques, on peut aussi enregistrer un versement avec sa facture, ou une avance d'un client sans facture.
- **Banque → caisse et caisse → banque** : une seule opération crée les deux côtés, reliés (sortie de la banque et entrée en caisse, ou l'inverse) par le compte 585 « Virements de fonds ». Le même retrait saisi à la caisse (« Approvisionnement » avec une banque) crée tout seul la sortie au journal de la banque. L'argent ne compte plus jamais deux fois, et le 585 montre l'argent parti mais pas encore arrivé.
- **Paiement fait directement par la banque** (compagnie maritime, fournisseur, administration) : demandé par la comptabilité, **validé par le PDG seul** (alerte sur son téléphone), puis exécuté avec le n° du virement ou du chèque. Frais bancaires et virements entre nos banques s'enregistrent aussi. Les droits de douane payés par la société à la banque sortent tout seuls du journal de la banque choisie.
- **Plan comptable SYSCOHADA** (Comptabilité › Plan comptable) : comptes rangés par classe avec leurs totaux, liens vers la balance, le grand livre et le livre journal. Le comptable **importe le plan de son cabinet** (copier-coller depuis Excel ou fichier CSV « numéro ; libellé ») : les comptes existants sont renommés, les nouveaux ajoutés, rien n'est supprimé. Il choisit aussi **le compte de chaque type d'opération** (caisse, clients, ventes, TVA, débours, droits, frais bancaires…) : toutes les écritures automatiques suivent ce choix.
- Anciens numéros du plan français remplacés une seule fois au démarrage, historique gardé : 512 → 521 « Banques (à répartir) », 445 → 4431, 4456 → 4452. Les anciennes lignes « Banque » se rangent dans la bonne banque en deux clics (Plan comptable › à répartir).
- **Date d'arrivée (ETA)** : chaque changement est gardé (ancienne date, nouvelle, qui, pourquoi) et les services sont prévenus.
- Une table et quelques colonnes sont ajoutées automatiquement au démarrage : aucune manipulation.

# Travail en parallèle, attente CAMCIS, conteneurs, ordres du PDG, comptabilité (3 décembre 2026)

- **Travail en parallèle** : dès que le secrétariat ouvre un dossier, tous les services sont prévenus et peuvent commencer leur part (GUCE, validation CAMCIS, acconage, enlèvement, suivi des conteneurs, facturation, contrôle comptable). Sur la fiche du dossier, le bloc « Travail des services » montre l'état de chacun (À faire, En cours, Fait, par qui, quand) ; chaque service marque sa part « Terminé » et les autres sont prévenus, puis tout le monde quand tout est fait. Nouvelle page **Travail des services** (menu) : les dossiers où votre part reste à faire, urgents en tête. Les formalités GUCE et la validation CAMCIS peuvent être saisies en avance (zone « Travail en avance ») : quand le dossier arrive à cette étape, il passe seul à la suivante. Les dossiers ouverts reçoivent leurs lignes de travail au démarrage, selon leur étape.
- **Bons et facture préparés en avance** : un bon d'acconage, d'enlèvement ou autre créé avant la validation CAMCIS est gardé « En attente CAMCIS » : il n'apparaît ni aux visas ni à la caisse. Une facture préparée en avance reste en brouillon, sans écriture ni message au client. Nouvelle page **En attente de validation**. Dès que le service validation valide la déclaration CAMCIS, les bons partent seuls aux visas (et la caisse est prévenue), et les factures passent à l'approbation de la direction (PDG, DG, DGA ou DAF), qui les émet. Aucun paiement n'est possible avant. Le PDG ou le DG peut libérer un bon à la main. Les bons GUCE partent tout de suite, comme avant.
- **Bons d'acconage et d'enlèvement** : en créant un bon, on choisit sa nature (acconage, enlèvement, GUCE, autre), avec des lignes proposées. Le bon s'appelle « Bon provisoire acconage », puis « Bon réel acconage » une fois justifié (même chose pour l'enlèvement). La fiche du dossier résume, pour chacun, le provisoire, le réel et l'état.
- **Suivi des conteneurs** : à l'ouverture, on saisit le navire, la date d'arrivée prévue (ETA) et la franchise (10 jours par défaut, réglable pour la société et pour chaque dossier). Nouvelle page **Suivi des conteneurs** : chaque jour l'agent pointe où est chaque conteneur (en mer, au port, sorti du port, sur camion, chez le client, vide rendu), avec lieu, note et photo, même sans réseau. Compte à rebours jusqu'à l'arrivée, puis jours de franchise restants. Dès qu'un conteneur arrive au port, tout le dossier passe en **urgent** (bandeau rouge, bons urgents en tête des visas et de la caisse, tâches à échéance, alerte à tous les services) ; l'urgence tombe quand plus aucun conteneur n'est au port. Rappel chaque matin à 8 h pour les conteneurs pas pointés. Un dossier ne peut être clôturé ni archivé que lorsque tous ses conteneurs sont rendus vides (y compris les dossiers déjà ouverts : il faut pointer leurs conteneurs).
- **Sortie de caisse sur ordre du PDG** (Caisse › Ordres du PDG) : l'agent payeur saisit la demande (bénéficiaire, montant, motif, description, pièce facultative). Le PDG seul la valide ou la refuse (motif), il est prévenu tout de suite. Un ordre donné par le PDG lui-même est validé d'office. La caisse paie ensuite (solde vérifié, un seul paiement), la sortie apparaît au journal de caisse (« Sortie sur ordre du PDG », compte 462) avec un reçu imprimable en deux exemplaires à faire signer. Nouveau **rapport X / Z de caisse** : X pendant la journée, Z après la clôture, par catégorie, par mode de paiement, sorties sur ordre du PDG et détail.
- **Espace Comptabilité** (comptable, DAF ; lecture PDG, DG, DGA, audit) : 1. d'où viennent les pièces (bons payés, mouvements de caisse, ordres du PDG, factures émises, règlements clients) ; 2. ce que fait la comptabilité (contrôler chaque pièce, choisir le compte, signaler une anomalie au DAF, rapprocher la banque avec le relevé) ; 3. ce qu'elle produit (clôture du mois avec verrouillage, exports CSV pour Excel ou le logiciel comptable).
- Tables et colonnes ajoutées automatiquement au démarrage, sans perte de données : aucune manipulation.

# Terrain : hors ligne, alertes, photos, visas d'un geste, pilotage (2 décembre 2026)

- **Caisse et visas sans réseau** : sur téléphone, les pages Caisse, Visas en attente, Bons en attente, Pilotage, Tableau de bord et Photo restent consultables sans connexion (dernière version vue, avec un bandeau « hors ligne, page enregistrée le … »). Un visa, un rejet, un ordre ou un paiement de bon, un mouvement de caisse, une régularisation, le paiement d'une dépense de dossier ou une photo faits sans réseau sont gardés dans le téléphone et envoyés seuls au retour de la connexion, dans l'ordre. Une pastille indique « Hors ligne » ou « N actions à envoyer » ; un appui montre la liste, permet de supprimer une action et affiche le résultat de chaque envoi (avec « Imprimer le reçu » pour un paiement). Le serveur refait ses contrôles à l'envoi (solde, visas, bon encore en attente) : une action refusée est signalée. Une action n'est jamais exécutée deux fois, même si elle arrive deux fois, et n'est jamais envoyée au nom d'un autre compte. Un mouvement de caisse saisi hors ligne garde l'heure réelle de la saisie. Les pages gardées sont effacées à la déconnexion.
- **Notifications** : quand un bon attend votre visa, la notification porte un bouton « Viser » (Android et ordinateur) qui pose le visa sans ouvrir l'application, ou le garde jusqu'au retour du réseau. L'icône de l'application installée affiche le nombre de notifications non lues. Les alertes déjà en place (bon à viser, bon prêt à payer, rappels après 12 h) sont inchangées.
- **Photos** : sur téléphone et tablette, chaque champ « pièce jointe » qui accepte les images a un bouton « Photographier » (appareil photo arrière). Les photos sont réduites avant l'envoi (2000 px), et plusieurs photos d'une même pièce deviennent un seul PDF. Nouvelle page **Photo vers un dossier** (menu, raccourci de l'application, bouton « Photographier une pièce » sur la fiche du dossier) : choisir le dossier, le type de pièce, prendre une ou plusieurs photos, envoyer. Mêmes droits que « Joindre un document ».
- **Visas d'un geste** : sur la liste des visas, glisser un bon vers la droite le vise (« Annuler » pendant 6 secondes), vers la gauche ouvre le rejet (pour modification ou définitif, avec le motif). Le visa ne se « bascule » plus : renvoyé deux fois, il reste posé.
- **Pilotage sur téléphone** (`/pilotage`, PDG, DG, DGA, DAF) : solde de la caisse et mouvements du jour, alertes (bons urgents à viser, dossiers en retard, écart ou absence de clôture de caisse, factures impayées depuis plus de 30 jours, avances non justifiées, demandes à décider), bons qui attendent votre visa, dossiers ouverts par étape, retards, facturé et encaissé du mois. Sur téléphone, l'onglet « Accueil » du PDG, du DG et du DGA devient « Pilotage ».
- Sur ordinateur, rien ne change.
- Une table est ajoutée automatiquement au démarrage (`OfflineOp`, actions hors ligne déjà reçues) : aucune manipulation.
- Le fichier `vapid-keys.json` (clés des notifications) ne fait plus partie du code ; il reste sur le serveur dans `/app/data`.

# Téléphone, tablette et ordinateur (26 novembre 2026)

- **Tableaux en cartes sur téléphone** : sous 768 px, chaque ligne de tableau devient une carte lisible (« libellé : valeur »), le nom en titre, les boutons en bas de la carte. Plus de défilement de côté. Valable pour tous les tableaux de l'ERP, y compris les lignes de saisie (facture, dépenses, barème). Sur ordinateur, rien ne change. Pour garder un tableau tel quel : `<table data-keep-table>`.
- **Barre du bas selon le métier** : Accueil, Dossiers, puis l'onglet du métier (Caisse pour la caisse, Visas pour la direction et l'audit, Factures pour la facturation et la comptabilité, Bons pour l'acconage et l'enlèvement, Personnel pour les RH, Clients sinon), Tâches et Menu, avec les compteurs en attente. Elle s'efface quand le clavier est ouvert.
- **Bouton retour** dans la barre du haut sur les pages intérieures (indispensable dans l'application installée sur iPhone, qui n'a pas de bouton retour). Le bouton retour du téléphone ferme d'abord la fenêtre ouverte.
- **Recherche** : une loupe qui s'ouvre sur toute la largeur de la barre.
- **Filtres repliés** : sur téléphone, les formulaires de filtre de 3 champs ou plus se replient derrière « Filtres et recherche » (le nombre de filtres actifs reste affiché).
- **Fenêtres en volet** : sur téléphone, les fenêtres montent du bas, leur contenu défile, leurs boutons restent visibles en bas.
- **Doigt et clavier** : boutons de 44 px (38 px pour les petits), cases à cocher plus grandes, champs en 16 px (l'iPhone ne zoome plus à chaque saisie), onglets qui défilent du doigt, glisser depuis le bord gauche pour ouvrir le menu.
- **Application installée** : la barre du haut ne passe plus sous l'heure et la batterie, l'application tourne en paysage sur tablette, raccourci « Nouveau dossier », barre de chargement entre deux pages.
- Correction : « Tous mes dossiers » (secrétariat, /dossiers/liste) affichait une erreur.

# Dépenses de dossier et commentaires partout (3 novembre 2026)

- **Dépenses de dossier aux 5 visas** : l'argent de la direction et toute autre dépense d'un dossier suivent les 5 visas habituels, dans l'ordre Audit, DAF, DGA, DG, PDG (un des deux auditeurs suffit). La caisse et la comptabilité sont informées de la décision. Le circuit déjà enregistré (PDG seul) est remplacé une fois au démarrage ; il reste modifiable dans Administration › Circuits d'approbation, où l'étape « Audit » est désormais proposée.
- **Autre dépense (payée par la caisse)** : dans « Compte du dossier », le bouton « Ajouter une dépense » propose « Argent de la direction » ou « Autre dépense ». Objet et explication obligatoires, bénéficiaire, et un commentaire facultatif pour la caisse et les visas (il ouvre la discussion de la demande). Après les visas, la caisse est prévenue et la dépense apparaît dans Caisse › À payer et sur la demande avec un bouton « Payer » (solde vérifié, un seul paiement possible). Le paiement sort de la caisse sur le dossier, passe au livre journal (622 / 571), compte dans les dépenses du dossier et sur la page « Préparer la facture ». Le demandeur est prévenu. Aucune dépense ne s'ajoute sur un dossier archivé.
- **Message pour un service** : chaque discussion (bon, demande, client, employé, facture, compte) propose « Pour : Caisse, Facturation, Comptabilité, Direction, Audit, Opérations, RH ». Tous les comptes du service choisi sont notifiés et le message porte l'étiquette « Pour : Caisse ».
- **Commentaires sur les cartes de bons** (Visas en attente, Bons en attente) : nombre de commentaires et dernier message, et un bouton pour commenter sans ouvrir le bon.
- **Nouvelles discussions** : sur chaque facture, sur le compte d'un représentant et sur le compte d'un membre du personnel (visible par la personne elle-même).

# Comptes, facturation et livre journal (3 novembre 2026)

- **Comptes** : « Donné par la caisse » retiré des cartes et du relevé. Les tuiles du compte (Plus, Moins, Solde, Bons à justifier) s'ouvrent d'un clic et montrent le détail des mouvements juste en dessous.
- **Argent de la direction pour un dossier** : depuis « Compte du dossier », la facturation déclare l'argent remis par la direction (douane, facilitation) : montant, à quoi il a servi, payé à qui, remis par qui. Le PDG valide ; le DG, la caisse et la comptabilité sont informés. Validé, il est enregistré en caisse en entrée et en sortie au même moment (le solde ne bouge pas), passe au livre journal (571 / 462 puis 622 / 571) et s'ajoute aux dépenses du dossier.
- **Compte du dossier** : toutes les dépenses enregistrées par le système (bons réels justifiés, argent de la direction, droits payés par la société), leur coût réel, le montant facturé et l'écart. En tête : dépensé, facturé au client, différence.
- **Préparer la facture** (nouvelle page) : les coûts réels sont figés ; la facturation choisit le montant facturé pour chaque dépense, ajoute ses lignes et ses honoraires, et voit la marge en direct. Le serveur reprend les coûts réels du système, jamais ceux du formulaire. Une seule facture finale par dossier. La ligne de facture garde la dépense facturée et son coût réel.
- **Livre journal** : colonnes N° dossier, client et représentant ; l'employé concerné sous le libellé. Filtres par client, représentant, n° de dossier et employé, avec le total des écritures filtrées. Chaque mouvement de caisse passe désormais au journal (journal CAI) avec ses liens, y compris les anciens ; les règlements de factures et la paie gardent leur écriture. Comptes utilisés : 622 débours et frais sur dossiers, 638 dépenses internes, 421 personnel, 411 clients, 462 apports de la direction, 512 banque, 585 virements de fonds, 658 / 758 divers.
- Un lien vers une section du dossier (#compte, #finance…) ouvre bien la section.

# Services : choisir parmi les employés existants (30 octobre 2026)

- **« Ajouter un employé à ce service »** ouvre la liste de tous les employés actifs (nom, rôle, service actuel) avec une recherche. « Ajouter » range l'employé dans le service (et le retire de l'ancien), « Retirer » l'enlève, « Responsable » le nomme chef du service. Les membres et le responsable actuels apparaissent en tête.
- **Responsable du service** : bouton « Choisir » / « Changer » sur chaque carte, et dans « Modifier » un champ de recherche qui propose tous les employés au lieu d'une longue liste déroulante. Un responsable sans service rejoint celui qu'il dirige ; s'il est déjà dans un autre service, il n'est pas déplacé.
- **Plus de création de compte depuis Services** : les comptes se créent uniquement dans Administration › Utilisateurs. Le super admin y va directement depuis la liste, avec le service déjà choisi.
- **Utilisateurs › « Assigner »** sur chaque rôle ouvre la liste de tous les employés (dossier RH) et de tous les comptes, avec une recherche. Un employé qui a déjà un compte reçoit ce rôle (son compte est réactivé s'il était désactivé). Un employé sans compte reçoit un identifiant et un mot de passe provisoire, et son compte est lié à son dossier RH. « Créer un collaborateur » reste pour une personne qui n'est pas encore dans le personnel. Le super admin ne peut pas changer son propre rôle.
- Le dossier RH de l'employé suit son service (depuis Services comme depuis la fiche utilisateur).

# Interface claire et nette (30 octobre 2026)

- **Bandeaux animés** (tableau de bord, caisse, espace administrateur) : halos verts qui flottent, reflet qui balaie, points qui glissent, pastilles d'icônes en lévitation ; le solde de la caisse et les chiffres du tableau de bord comptent jusqu'à leur valeur. Tout s'arrête si l'appareil demande moins d'animations, et rien ne s'imprime.
- **Ombres douces** : cartes, tuiles, bandeaux, menu et boutons se détachent légèrement du fond gris très clair ; les tuiles cliquables et les boutons se soulèvent au survol. Rien à l'impression.
- **Une seule couleur, le vert** : tous les modules, les étapes du dossier, les tuiles, les services et les graphiques utilisent des nuances de vert. Le rouge reste pour les refus, retards et montants dus ; l'ambre pour ce qui attend. Les services gardent leurs couleurs si elles ont été choisies à la main ; les couleurs d'origine passent au vert au démarrage.
- **Nouveau thème** (`assets/css/clean.css`, chargé après `app.css`) : fond blanc, barre latérale claire, police Instrument Sans, cartes à bordure fine sans ombre, boutons à plat, tableaux et badges pastel. Chaque module garde sa couleur (icônes du menu, boutons, tuiles).
- **Tuiles chiffrées en couleurs pastel** (tableau de bord, factures, caisse, comptes, bons payés) et **bandeaux d'accueil clairs** à la place des bandeaux sombres (tableau de bord, caisse, espace administrateur, discussion du dossier).
- **Tableau des tâches** : en-têtes de colonne pastel ; page de connexion aux couleurs vertes.
- Arrondis harmonisés (12 px au plus).

# Reçu de caisse et registre des bons payés (28 octobre 2026)

- **Reçu de caisse** : quand la caisse paie un bon, la plateforme lui donne un n° de reçu (RC-2026-0001…) et ouvre le reçu à imprimer en deux exemplaires (bénéficiaire et souche caisse) : montant en chiffres et en lettres, bénéficiaire, motif, bon, dossier, mode de paiement, caissier, cases de signature. Les bons déjà payés ont été numérotés dans l'ordre de paiement.
- **N° du reçu papier signé** : la caisse le saisit au moment de payer, ou plus tard sur le reçu ou dans le registre ; elle peut joindre la photo du reçu signé. Seule la caisse le saisit.
- **Menu « Bons payés »** (caisse, direction, comptabilité, audit) : les bons payés du jour (ou d'une période), classés par façon d'émettre le bon (bons de dossier, débours, bons supplémentaires, dépenses internes par catégorie), avec leur reçu, le n° papier, le montant justifié et les totaux. Filtre « reçu signé à saisir », recherche, impression et export Excel. Le menu affiche à la caisse le nombre de reçus signés à saisir sur 30 jours.

# Dossiers, caisse, visas, demandes et facturation (27 octobre 2026, 2e lot)

- **Rejet par le secrétariat** : à l'étape « Créé », le secrétariat peut rejeter un dossier avec un motif (ex. « Client pas prêt à valider »). Le dossier reste au secrétariat, signalé « Rejeté » ; le rejet se lève, ou tombe à la transmission au GUCE.
- **N° de dossier à partir du GUCE** : chaque dossier reçoit son numéro (2026-0001, 2026-0002…) quand il est transmis au GUCE. Avant, il n'a pas de numéro et ne compte pas dans les statistiques du mois. Les dossiers déjà passés au GUCE ont été numérotés dans l'ordre de création.
- **Compte du représentant** : toutes les opérations de ses dossiers y figurent (bons payés, au montant réel une fois justifiés ; droits avancés par la société ; règlements des factures), avec la liste de ses dossiers. Deux impressions : le relevé, et l'activité (les dossiers).
- **Caisse** : l'entrée ne propose plus le dépôt, le reliquat d'un bon ni le remboursement ; la sortie ne propose plus le représentant, le complément ni le paiement à un employé (les comptes passent par la page Comptes, les reliquats par la file Reliquats). Le compteur des bons apparaît aussi sur le menu Caisse.
- **Deux rejets d'un bon** par les titulaires de visa : « rejet pour modification » (le demandeur corrige le montant et renvoie ; les visas repartent de zéro) et « rejet définitif ». L'audit vise maintenant tous les bons.
- **Bon supplémentaire** : quand la dépense réelle dépasse l'avance, le complément devient un bon supplémentaire qui suit les visas avant d'être payé par la caisse (plus de paiement direct du complément).
- **Dépenses internes** : visées par le DAF puis le PDG, et par l'audit ; le DG est informé à la création et à la validation.
- **Demandes** : congé = responsable du service puis RH, le DG et le PDG sont prévenus de la décision (acceptée ou refusée, avec le motif). Avance sur salaire et autres demandes = DAF puis PDG, le DG est prévenu.
- **Débours** depuis Dépenses internes : on choisit un dossier ouvert (le plus récent en tête) et on émet un bon qui entre dans les dépenses du dossier.
- **Facturation** : toutes les dépenses justifiées du dossier sont proposées, cochées, dans la facture finale ; la facturation décoche ou corrige. Vue « Par représentant » (ses dossiers, dépenses, facturé, reste) puis accès à la facturation de chaque dossier. Le PDF de facture porte le n° de facture et le n° de dossier.
- **Plus de « logistique »** nulle part : la société s'appelle YM-TRANSIT (aussi dans les données existantes) et le service Achats a le code ACHATS.

# Ressources humaines et paie (octobre 2026)

- **Menu Ressources humaines** (RH, DAF, direction) : tableau de bord (effectif par service, absents de la
  semaine, contrats qui finissent, coût de la dernière paie) et **dossier de chaque employé** : identité,
  poste, service, contrat, salaire et primes fixes, banque, n° CNPS et NIU, pièces (contrat, CNI, diplômes…),
  notes RH. Un dossier a été créé automatiquement pour chaque compte existant.
- **Compte de connexion depuis le dossier** (mot de passe provisoire à changer) ; un départ désactive le compte.
- **Congés payés** : 1,5 jour par mois de service, moins les congés annuels approuvés dans Demandes.
- **Paie mensuelle Cameroun** : la RH prépare la paie (un bulletin par employé), saisit primes du mois,
  absences et avances ; le DAF, le DG ou le PDG la valide. Calcul : CNPS (pension, allocations familiales,
  accidents du travail), IRPP et CAC, CFC, FNE, RAV, TDL. **Tous les taux se règlent dans RH › Barème de
  paie** : à faire vérifier par le comptable avant la première paie.
- À la validation, **l'écriture de paie** est passée au journal PAI (661, 664, 6412 / 431, 4472, 421, 422) et
  chaque employé reçoit son bulletin. Au paiement : écriture 422 / banque ou caisse (et sortie de caisse
  « Paie du personnel » si payé en espèces).
- **Bulletin de paie** imprimable ou en PDF ; **Mes bulletins** pour chaque employé ; exports Excel du livre
  de paie et de l'ordre de virement.
- Le **résultat par service** compte maintenant les salaires (coût total, charges patronales comprises).
- Lien « Transport (camions) » vers https://accounting.ym-transit.com par défaut.

# Lien vers la plateforme transport (octobre 2026)

- Le transport par camions reste sur sa propre plateforme. Un lien « Transport (camions) » apparaît dans le menu,
  section « Autres plateformes », et l'ouvre dans un nouvel onglet.
- L'adresse se règle dans Administration › Plateformes externes (PDG, DG, super admin), sans redéploiement.
  D'autres plateformes peuvent y être ajoutées. Avant tout réglage, la variable TRANSPORT_URL est utilisée.

# Discussion sur les demandes, les bons et les clients (octobre 2026)

- Chaque demande, chaque bon et chaque fiche client a maintenant sa **discussion**, comme celle des dossiers :
  messages, photos, vidéos et documents (10 fichiers, 64 Mo chacun), mentions avec @ (la personne citée est
  prévenue), suppression de ses propres messages pour tout le monde. Mise à jour en direct.
- Les personnes liées à la fiche (demandeur, validateurs, auteur du bon) et celles qui ont déjà écrit sont
  prévenues de chaque nouveau message. La discussion d'une demande n'est visible que par les personnes de son
  circuit, la direction et la RH. Les comptes en lecture seule peuvent lire mais pas écrire.

# Demandes et circuit d'approbation (octobre 2026)

- **Menu Demandes** : congé ou absence, achat, réparation ou entretien, autre demande (avance, formation,
  mission…). Pièces jointes possibles. Pour un congé, les jours ouvrés sont comptés automatiquement.
- **Circuit de validation étape par étape** : d'abord le responsable du service du demandeur, puis selon le
  type et le montant (ex. achat : DAF ; à partir de 500 000 F : DG ; à partir de 2 000 000 F : PDG ; congé : RH).
  Chaque validateur est prévenu à son tour, le demandeur à chaque étape. Un refus exige un motif.
- **Onglet « À valider »** avec validation en un clic, compteur dans le menu. La direction et la RH voient
  toutes les demandes et les absents de la semaine.
- Personne ne valide sa propre demande ; sans responsable de service, le DG prend l'étape ; la demande du DG
  va au PDG ; celle du PDG est validée d'office.
- **Administration › Circuits d'approbation** (PDG, DG) : changer les étapes et les tranches de montant.
- Un achat ou une réparation approuvé peut être transformé en dépense interne pré-remplie (bouton
  « Demander l'argent à la caisse »).

# Services et centres de coût (octobre 2026)

- **Services de l'entreprise** (Administration › Services) : Direction générale, Transit & douane, Transport
  routier, Comptabilité & finance, Ressources humaines, Commercial & marketing, Achats & magasin. On peut en
  créer d'autres, changer le nom, la couleur, l'icône, le responsable et les membres.
- **Chaque employé appartient à un service.** Au premier démarrage, chacun est rangé selon son rôle ; les
  anciennes écritures sont rattachées automatiquement. Le service se choisit aussi dans la fiche utilisateur.
- **Chaque mouvement d'argent porte un service** (centre de coût) : bons de débours, dépenses internes,
  mouvements de caisse, factures clients et fournisseurs. Un dossier va à Transit & douane ; une dépense
  interne va au service de son auteur (modifiable dans le formulaire) ; la caisse peut choisir le service
  d'une entrée ou sortie manuelle.
- **Résultat par service** (Pilotage) : facturé, encaissé, dépenses de caisse, factures fournisseurs et
  résultat de chaque service sur une période, avec le détail des principales dépenses.

# Fiche dossier allégée et discussion de groupe (octobre 2026)

- **Fiche dossier plus claire** : en haut, l'en-tête, la prochaine action, les conteneurs et les pièces
  obligatoires. Le reste est rangé derrière des boutons (« Le dossier en détail ») qui ouvrent un panneau à la
  fois : Douane · CAMCIS, Documents, Bons de débours, Importateur, Spécifications, Étapes et tâches,
  Suivi client, Chronologie. Un lien direct (ex. bouton BAE) ouvre la bonne section.
- **Rentabilité et Factures et devis** n'apparaissent qu'à partir de l'étape Facturation.
- **Discussion du dossier** fixée à droite, comme un groupe WhatsApp : messages en direct sans recharger,
  changements d'étape affichés dans le fil, brouillon conservé. Chaque message prévient tous les membres
  du dossier (ceux qui y ont travaillé et les responsables de l'étape en cours), direction comprise.
  Sur téléphone et tablette : bouton rond en bas à droite avec le nombre de messages non lus.
- Correction : la direction (PDG, DG, DGA, DAF, audit) ne pouvait pas écrire dans la discussion.

# Version 4 : circuit complet, caisse et dépenses internes (octobre 2026)

## Ce qui change pour les utilisateurs

1. **Nouveau dossier en 6 étapes** (Client, Expédition, Conteneurs, Pièces, Douane et fisc, Vérifier) avec
   les boutons Suivant et Précédent. Rien n'est enregistré avant la dernière étape.
2. **Conteneurs du BL** : la secrétaire saisit chaque numéro (ou colle une liste), avec le type et le scellé.
   Le numéro est contrôlé (format ISO), et la recherche trouve un dossier par numéro de conteneur.
   La liste reste modifiable sur la fiche du dossier.
3. **Accès au circuit** : toute la ligne d'un dossier est cliquable, et la liste a une vue « Par étape ».
4. **GUCE : le DESC devient le BESC.**
5. **Nouvelle étape 4 « Facture 1 & banque »**, après la validation CAMCIS. Le service facturation émet la
   facture 1 (droits de douane) au client, puis saisit la quittance bancaire, le montant, la date, la banque
   et le scan. La quittance n'est plus demandée à la validation.
6. **Mise à jour en direct** : les pages se mettent à jour seules quand quelqu'un agit ailleurs. Pendant la
   saisie d'un formulaire, un bouton « Actualiser » apparaît au lieu de recharger.
7. **Bon réel** : les lignes du bon provisoire sont verrouillées. Le montant réel se saisit en face de chaque
   ligne, une dépense imprévue s'ajoute en nouvelle ligne, et le bon compare prévu, réel et écart.
8. **La caisse suit chaque bon dès sa création** et les visas en direct, avec une notification à chaque visa.
   Elle paie quand les visas sont complets, ou plus tôt sur ordre du PDG ou du DG (nom enregistré et imprimé).
9. **Module Caisse** (`/caisse`) : solde, entrées (règlement client lié à une facture, approvisionnement,
   reliquat, remboursement), sorties, journal avec solde cumulé, export CSV, clôture du jour avec écart
   signalé au DAF. Bons payés, reliquats et compléments s'y inscrivent seuls.
10. **Dépenses internes** (`/depenses`) : demande d'argent hors dossier, visée par le DAF et le DG, plus le
    PDG à partir de 500 000 F (`INTERNAL_PDG_THRESHOLD`). La caisse paie, le demandeur justifie ensuite.
11. **Nom du dossier = nom du client**, avec le BL et le contenu juste en dessous (ex. SOFOMEUTEX, puis
    « BL 2548956656 · Articles friperie »). La référence est créée seule à partir du client et du BL
    (SOFOMEUTEX-2548956656, ou le sigle entre parenthèses pour un nom long). Le contenu est obligatoire.
12. **Mon espace** (`/mon-espace`) : dossiers à mon étape avec retard, mes tâches, mes demandes, mon mois.

## Corrections du circuit

- **Montants des PDF** (bons et factures) : « 80 /000 F » s'affiche maintenant « 80 000 F ». Un nom de client
  long ne chevauche plus le NIU sur la facture.
- **Les fenêtres (ajouter une prestation, encaisser, modifier un client, tâches…) bloquaient la page** :
  elles s'ouvraient sous leur fond gris. Cause : une règle de mise en page (`isolation` sur la zone principale).
  Corrigé pour toutes les fenêtres de l'application (149 vérifiées sur 8 rôles).
- Le service facturation ne pouvait pas « Marquer facturé » : le rôle manquait.
- Chaque bouton d'étape vérifie l'étape du dossier et le rôle (un double clic ne fait plus sauter d'étape).
- Une facture manuelle ne fait plus passer n'importe quel dossier en clôture.
- La saisie CAMCIS n'efface plus la quittance.
- Le paiement d'une facture d'une deuxième société ne plante plus (« Comptes requis introuvables »).
- Deux factures ou bons créés dans la même seconde ne se bloquent plus (numéro en double).
- Les rappels automatiques gèrent les dépenses internes et les visas « non requis ».
- Une erreur dans une page affiche un message au lieu d'arrêter le serveur.
- Les anciennes notifications ne s'empilent plus à l'écran à chaque page.

## Base de données

Nouvelles tables (Conteneur, CaisseMouvement, CaisseCloture) et colonnes facultatives : mise à jour
automatique au démarrage, sans perte de données.

# Corrections de sécurité et de fiabilité (octobre 2026)

## Ce qui change

1. **`/demo-login` est désactivé.** Il connectait n'importe qui en Super Admin sans mot de passe.
   Il ne fonctionne plus que hors production avec `ENABLE_DEMO_LOGIN=true`.
2. **Les mots de passe ne sont plus réinitialisés au démarrage.** Les comptes initiaux ne sont créés
   que sur une installation neuve (personne ne s'est encore connecté), et doivent changer leur mot
   de passe à la première connexion. `prisma/seed.ts` ne vide plus jamais une base qui contient des utilisateurs.
3. **`prisma-check.js` ne supprime plus jamais la base.** Il ne bascule plus sur une base vide et
   n'utilise plus `--accept-data-loss`. En cas de problème, le démarrage s'arrête avec un message clair.
   `nixpacks.toml` ne lance plus `db push --accept-data-loss` non plus.
4. **Les fichiers de `/uploads` exigent une connexion.** `/api/debug-prisma` est réservé au Super Admin.
   Les cookies et identifiants de session ne sont plus écrits dans les logs. Plus de secret de session codé en dur.
5. **Contrôle des rôles** sur toutes les routes `/facturation` (module facturation) et `/stock` (module stock).
   **Les 5 visas (PDG, DG, DGA, DAF, Audit) sont obligatoires** pour approuver un bon provisoire, quel que
   soit l'approbateur. Un bon déjà approuvé ou rejeté ne peut plus être ré-approuvé. Les signataires reçoivent
   maintenant la notification « Nouveau Bon Provisoir créé » (le rôle « direction » n'existait pas).
6. **La page « Nouvelle facture » (`/facturation/new`) ne plante plus** (ordre des routes corrigé).
7. **`package-lock.json` régénéré** : `npm ci` fonctionne de nouveau.
8. Correction annexe : un utilisateur obligé de changer son mot de passe ne pouvait pas le faire
   (le formulaire était redirigé). C'est corrigé.

## À faire après le déploiement

- Comme l'ancienne version remettait les mots de passe par défaut à chaque démarrage, **tous les comptes
  ont actuellement leur mot de passe par défaut** (`admin123`, `pdg123`...). Changez-les tout de suite,
  ou forcez le changement depuis Admin > Utilisateurs.
- Définissez `SESSION_SECRET` dans Coolify (sinon un secret temporaire est utilisé et les sessions sont perdues à chaque redémarrage).
- Vérifiez que `/app/data` (base) et `/app/uploads` (fichiers) sont sur des volumes persistants.

## Version 3 — circuit douanier, rentabilité et application installable

### Circuit du dossier
- L'étape 3 s'appelle **Validation CAMCIS**. On y saisit le n° de déclaration, la date, les droits liquidés, la quittance et le **circuit** (vert, jaune, rouge).
- Circuit jaune ou rouge : une **visite douanière** est créée (tâche + alerte à l'acconage) et doit être marquée terminée.
- Saisie du **bon à enlever (BAE)** ; le client est prévenu par e-mail quand la marchandise est libérée.
- **Pièces obligatoires** par étape (BL et facture commerciale avant le GUCE, quittance d'assurance avant la validation, déclaration CAMCIS avant le traitement, quittance + BAE (+ visite) avant la facturation). Le dossier ne peut pas avancer s'il en manque.
- **Délais par étape** (24 à 72 h) : badge « Reste X h » / « En retard » sur le dossier, alerte aux responsables et à la direction en cas de retard.
- Historique daté de chaque changement d'étape (`DossierStageLog`).

### Argent
- Carte **Rentabilité** sur chaque dossier : avances, dépenses justifiées, facturé, encaissé, marge (HT), avances non justifiées, dépenses non facturées.
- **Facture en un clic** à partir des bons réels (débours exonérés) + honoraires avec TVA 19,25 %, écriture comptable comprise. Les factures sont désormais liées au dossier (`Document.dossier_id`).
- L'envoi de la facture (étape Facturation) exige une facture liée au dossier.

### Direction et rappels
- Page **Visas en attente** (`/bons/visas`) : un bouton « Viser » par bon, pensé pour le téléphone.
- Rappels automatiques : visas en attente (toutes les 12 h), décaissement en attente, avances non justifiées après 7 jours, dossiers en retard.

### Clients
- **Lien de suivi** privé par dossier (`/suivi/<code>`), sans montants, à envoyer par WhatsApp ou e-mail.
- E-mails automatiques aux étapes clés si `SMTP_HOST` est configuré et que le client a un e-mail.

### Pilotage
- Page **Pilotage & rentabilité** (`/rapports`) : temps moyen par étape, dossiers en retard, avances non justifiées, dépenses non facturées, rentabilité par dossier, activité par client et par port, dépenses par nature.

### Application installable (PWA) et notifications push
- Manifeste, icônes, service worker, page hors ligne : l'ERP s'installe sur Android, iPhone (via « Sur l'écran d'accueil ») et ordinateur.
- **Notifications push** : chaque employé est prévenu sur son téléphone dès qu'un dossier arrive à son niveau, qu'un visa l'attend ou qu'un retard est détecté, même application fermée. Activation depuis la cloche ou le menu utilisateur.
- Nécessite HTTPS (fourni par Coolify). Voir les nouvelles variables dans `.env.example`.

### Caisse regroupée
- En tête : le solde de la caisse en grand, les entrées et sorties du jour, la dernière clôture, et trois boutons (Entrée, Sortie, Clôturer).
- « À traiter » : quatre boutons (À payer, Régularisations, En cours de visa, Factures à encaisser) avec leur nombre ; un seul panneau ouvert à la fois. « Encaisser » sur une facture pré-remplit l'entrée (catégorie, facture, montant restant).
- Clôture dans une fenêtre : solde attendu, argent compté, écart calculé pendant la saisie.
- Journal regroupé par jour avec les totaux du jour ; seuls les mouvements du jour sont dépliés, 8 lignes puis « Voir les autres ». Filtres repliés derrière un bouton, export Excel inchangé.

### Reçus sur chaque ligne du bon réel
- Un bouton « Reçu » à côté de chaque ligne (prévue ou imprévue) : photo (l'appareil photo s'ouvre sur téléphone) ou PDF, plusieurs fichiers possibles. Le bouton passe au vert avec le nom du fichier.
- Au moins un reçu est obligatoire (contrôlé dans le navigateur et sur le serveur) ; « Autres reçus » reste disponible pour les pièces générales.
- Sur le bon, chaque ligne affiche son reçu (« Voir ») ou « Sans reçu » pour que la caisse le voie d'un coup d'œil.
- Corrigé : les reçus d'un bon de dossier ne s'ouvraient pas depuis la page du bon (ils étaient cherchés dans le mauvais dossier).
- Sur téléphone, le bon réel s'affiche ligne par ligne, sans défilement horizontal.

### Tout employé peut demander un bon dans un dossier
- Bouton vert « Demander un bon » en haut de chaque dossier, et formulaire dans « Bons de débours ». Ouvert à tous les comptes (sauf lecture seule), à toutes les étapes jusqu'à la facturation ; refusé une fois le dossier clôturé ou archivé.
- Le bon suit le circuit habituel (visas, ordre, paiement par la caisse). Le dossier ne change pas d'étape ; seul le premier bon en « En traitement » le fait passer à « Bon provisoire », comme avant.
- Le demandeur justifie ensuite sa dépense (bon réel avec reçus) depuis le bon, Mon espace ou la notification : une seule page pour les bons de dossier et les dépenses internes. Les dépenses hors dossier restent dans « Dépenses internes ».

### Discussion du dossier façon WhatsApp
- **Mentions** : taper « @ » ouvre la liste des membres ; la personne mentionnée reçoit « 🔔 X vous a mentionné » et voit son nom surligné.
- **Photos, vidéos, audio et documents** (10 fichiers, 64 Mo chacun) : aperçu avant envoi, barre de progression, photos en grille et en plein écran, vidéos lues dans le fil. Coller une capture d'écran l'ajoute aussi.
- **Répondre** à un message (citation cliquable), **copier**, **supprimer pour tous** (son propre message ; le super admin peut tout supprimer). Le texte reste en base pour l'historique, mais n'est plus visible et ses pièces ne s'ouvrent plus.
- **Accusés de lecture** : ✓ envoyé, ✓✓ lu par quelqu'un, ✓✓ bleues lu par tout le groupe ; « Vu par… » liste qui a lu et à quelle heure, et qui n'a pas encore lu.
- Menu d'un message : flèche au survol sur ordinateur, appui long sur téléphone.
- Grand écran : la discussion reste fixée sous la barre du haut, même en bas de page.
- Base : nouvelle table ChatSeen et colonnes facultatives sur DossierComment, ajoutées au démarrage sans perte de données.

## Socle, étape 1 : PostgreSQL et sauvegardes
- **La base passe de SQLite à PostgreSQL.** Au premier démarrage, `prisma-check.js` recopie automatiquement `/app/data/prod.db` si PostgreSQL est vide (une seule transaction, nombres de lignes vérifiés table par table, fichier SQLite jamais modifié). Copie manuelle possible : `node prisma/import-sqlite.js <prod.db>`. Guide pas à pas : `plan/deploiement-postgresql.md`.
- Démarrage refusé avec un message clair si `DATABASE_URL` pointe encore vers un fichier SQLite ; nouvel essai pendant une minute si PostgreSQL n'est pas encore prêt.
- La recherche globale ignore maintenant les majuscules et minuscules (comme avant sous SQLite).
- **Sauvegarde automatique quotidienne** (toutes les tables, `.json.gz`, 14 gardées) dans `/app/data/backups`, avec la page *Administration > Sauvegardes* (état, téléchargement, sauvegarde immédiate) et `node prisma/restore-backup.js` pour restaurer dans une base vide.
- Les clés des notifications push restent dans `/app/data` : les téléphones déjà abonnés continuent de recevoir les notifications.
- `docker-compose.dev.yml` fournit un PostgreSQL local.
- Corrigé : la page « Nouvelle tâche » plantait (variable inexistante dans la vue).

## Nouveau mot de passe après chaque mise à jour

- À chaque nouvelle version déployée, tous les comptes actifs doivent choisir un nouveau mot de passe à leur prochaine connexion : ils se connectent avec l'ancien, puis l'écran Mon profil leur demande d'en choisir un autre avant d'accéder aux modules.
- La version est détectée automatiquement (empreinte du serveur compilé) ; `APP_VERSION` peut la fixer, `PASSWORD_RENEW_ON_UPDATE=false` coupe le renouvellement.
- Le nouveau mot de passe doit être différent de l'actuel.
- Correction : les messages d'erreur de la page Mon profil (mot de passe incorrect, confirmation différente…) ne s'affichaient pas.

## Correction : le serveur redémarrait en boucle au premier démarrage sur PostgreSQL

- La reprise automatique de prod.db s'arrêtait sur « Cycle de clés étrangères : User → Departement → User » (un employé appartient à un service, un service a un responsable). Le démarrage était interrompu, PostgreSQL restait vide, et le conteneur recommençait.
- La reprise et la restauration d'une sauvegarde copient maintenant ces liens en deux temps (la clé du service de chaque utilisateur est remplie à la fin). Testé sur quatre anciennes bases (jusqu'à 5 891 lignes) et sur la restauration d'une sauvegarde complète : données identiques.
- package.json indique Node 22.13 ou plus (nécessaire pour lire l'ancienne base SQLite).

## Pièces obligatoires bien visibles, BAE facultatif

- Quand il manque une pièce obligatoire, un bandeau orange apparaît en haut de « Prochaine action » avec la liste des pièces manquantes, et l'encadré « Pièces obligatoires » passe en orange avec un compteur rouge (les pièces manquantes en premier). Vert quand tout est fourni, gris quand rien n'est exigé.
- Le bon à enlever (BAE) n'est plus obligatoire : un dossier dont tous les bons sont justifiés passe en facturation sans lui. Il peut toujours être saisi plus tard. Un bouton « Passer en facturation » débloque les dossiers qui n'attendaient plus que le BAE.
- La frise des étapes tient sur une seule ligne (l'étape « Archivé » passait à la ligne).

## Lot 1 du 26 octobre : saisie en majuscules, montants lisibles, valeur CAF

- Page Stock retirée (menu et page ; les anciens liens renvoient au tableau de bord).
- Nouveau dossier : le RCCM n'apparaît plus dans l'encadré client.
- Tout texte tapé passe en MAJUSCULES sur toute la plateforme (champs et zones de texte), sauf les e-mails, mots de passe, adresses web, la recherche et les discussions.
- Les montants s'affichent par groupes de trois chiffres pendant la saisie (1 250 000) ; le formulaire envoie toujours le nombre sans espaces. Les montants enregistrés dans les journaux sont aussi écrits ainsi.
- Nouveau dossier : la « Valeur CAF (FCFA) » est obligatoire (contrôlée à l'écran et par le serveur).

## Lot 2 du 26 octobre : validation CAMCIS

- N° d'ordre attribué à chaque déclaration validée (AAAA-MM-NNN, la numérotation repart à 001 chaque mois). Les dossiers déjà validés ont été numérotés au démarrage, dans l'ordre de leur validation.
- Nouveau « Registre des validations » (menu Opérations) : dossiers validés regroupés par mois avec leur nombre, filtres (mois, dates, client, circuit, recherche), tri, export Excel.
- N° GN et N° DAU : deux nouveaux champs obligatoires pour valider.
- Articles et codes tarifaires saisis à la validation, avec propositions pendant la frappe (par article ou par code). Chaque code saisi est gardé dans le dictionnaire « Codes tarifaires », consultable par tous, où l'on peut aussi ajouter des codes un par un ou coller une liste.

## Lot 3 du 26 octobre : facture 1

- Un seul formulaire « Facture 1 et paiement des droits » : droits liquidés, frais bancaires, total calculé en direct (droits + frais), banque, paiement par (le client ou la société), mode de paiement (banque ou caisse), n° et pièce de quittance.
- La facture 1 est émise automatiquement à l'enregistrement quand tout est rempli (plus de second bouton « Émettre la facture »). Son montant comprend les frais bancaires. S'il manque une information, rien n'est émis et un message rouge dit ce qui manque.
- Payé par la société en caisse : la sortie de caisse (droits + frais) est enregistrée en même temps.
- « Argent versé par » est remplacé par « Paiement par » (client ou société).
- Nouvelle page Administration › Banques (direction, DAF, comptabilité) : on ajoute, renomme ou retire une banque ; le formulaire propose la liste au lieu d'un texte libre. Les banques déjà saisies sur des dossiers et les principales banques du pays sont ajoutées au premier démarrage.

## Lot 4 du 26 octobre : bons provisoires

- Choix obligatoire « Urgent / Non urgent » à l'émission de tout bon provisoire, bon de dossier comme dépense interne, quel que soit l'émetteur.
- Un bon urgent passe en tête des visas et de la caisse, avec un bandeau rouge « URGENT » ; les notifications commencent par « 🔴 URGENT ». Le badge apparaît aussi sur la page du bon, dans le dossier, dans Dépenses internes et sur le PDF.
- Contenu du bon de dossier : nom de l'émetteur, client, montant, BL, marchandise, puis la référence interne en petit.
- Contenu du bon interne : nom de l'émetteur, raison du bon et détail des lignes.

## Lot 5 du 26 octobre : caisse, reliquats, banques et comptes

- Entrées de caisse : « Reliquat rendu sur un bon (bon justifié) » affiche directement les bons qui attendent leur reliquat ; on en choisit un et Enregistrer le solde (le montant est celui du bon). « Reliquat reçu d'un bon (retour en caisse) » : le porteur rend tout ou partie de l'argent avant de justifier ; tout rendu, le bon est clos ; une partie, elle est déduite à la régularisation. « Autre entrée » reste.
- Panneau « Reliquats » dans À traiter : chaque bon avec le montant à recevoir ou à payer, et un bouton Encaisser ou Payer qui le solde en un clic.
- Sorties : « Complément payé sur un bon » (même liste de bons) et « Paiement à un représentant ou un employé ».
- Banques : le versement à la banque se fait en choisissant la banque dans la liste (obligatoire) ; la liste apparaît aussi pour un approvisionnement, un chèque ou un virement. La banque figure dans le journal et l'export Excel.
- Comptes (menu Caisse & dépenses) : chaque représentant et chaque employé a son compte et son relevé. Un règlement client versé par un représentant est crédité sur son compte ; ce que la caisse lui paie y figure aussi. Pour le personnel : bons payés, reliquats rendus, compléments, paiements, et les bons encore à justifier. Chaque employé voit son propre compte (Mon espace › Mon compte) ; la fiche d'un représentant a un lien « Relevé de compte ». Les mouvements déjà liés à un bon ont été rangés sur le compte de son porteur.
- Correction : le message de confirmation s'affiche de nouveau sur la page d'un bon après une justification ou une demande de dépense.

## Modifications du 27 octobre

- Comptes : boutons « Créditer » et « Débiter » sur le relevé de chaque représentant et de chaque employé (caisse). Un dépôt crédite le compte et entre en caisse ; un paiement débite le compte et sort de la caisse ; la banque est demandée pour un chèque ou un virement. Sens du compte : ce que la caisse donne est un moins, ce que la personne verse, rend ou justifie est un plus (un bon payé puis justifié revient à zéro). Nouvelle catégorie d'entrée « Dépôt sur un compte ».
- Comptes : seule la caisse crédite ou débite directement, et jamais son propre compte. Tout autre utilisateur (et l'agent de caisse sur son propre compte) fait une **demande de dépôt ou de retrait** : rien ne bouge tant qu'un agent de caisse, autre que le demandeur et le titulaire, ne l'a pas confirmée. La caisse retrouve les demandes dans la file « Dépôts & retraits » ; à la confirmation, le mouvement entre ou sort de la caisse et du compte ; un refus (avec motif) ne bouge rien. Le demandeur est notifié et voit l'état de ses demandes sur son relevé.
- Fournisseurs retirés (menu, fournisseurs, bons de commande, factures fournisseurs) ; les anciens liens renvoient au tableau de bord.
- Services : bouton « Ajouter un utilisateur à ce service » ; le compte est rangé dans le service, reçoit un mot de passe provisoire à changer et son dossier RH. Le rôle super administrateur ne peut pas être donné depuis cette page.
- Ressources humaines : onglets communs (Vue d'ensemble, Employés, Paie, Congés, Barème, Services) ; vue d'ensemble avec ce qui attend la RH (paie du mois, dossiers à compléter, congés à valider, fins de contrat) ; liste des employés en tableau avec salaire, état du dossier et filtre « Dossiers à compléter ».
- Interface : tableau de bord de la direction limité aux 6 premiers bons à viser (urgents d'abord) avec lien vers tous ; cartes de bons plus lisibles ; page Factures et devis refaite (indicateurs, barre d'encaissement, état) ; port abrégé dans la liste des dossiers ; cartes chiffrées cliquables corrigées.
