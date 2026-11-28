# Règles métier : qui est responsable de quoi

Les droits ne dépendent pas seulement du rôle : le serveur vérifie aussi **le lien entre l'utilisateur et la donnée** (sa classe, sa matière, son enfant, son devoir). Toutes ces règles sont appliquées côté API (l'interface masque seulement les boutons) et couvertes par les tests automatisés (`npm test`, section 7).

## Matrice des responsabilités

| Action | Élève | Parent | Enseignant | Comptable | Directeur | Administrateur | Éditeur SaaS |
|---|---|---|---|---|---|---|---|
| Attribuer / modifier une note | – | – | **Oui, uniquement dans les matières qu'il enseigne à la classe de l'élève** | – | Consultation | Consultation | Consultation |
| Publier / modifier un devoir | – | – | **Oui, dans ses matières ; seulement ses propres devoirs** | – | Consultation | Consultation | Consultation |
| **Rendre un devoir** | **Oui, uniquement son propre travail** | Non (consulte et marque « vu ») | – | – | – | – | – |
| Noter un devoir rendu, publier le corrigé | – | – | **Oui, uniquement ses devoirs** | – | – | – | – |
| Planifier contrôle / devoir surveillé | – | – | **Oui, dans ses matières et ses classes** | – | Peut retirer (modération) | Peut retirer (modération) | – |
| Planifier examen / oral de synthèse | – | – | – | – | **Oui** | **Oui** | – |
| Événements et vacances | – | – | – | – | **Oui** | **Oui** | – |
| Saisir une absence | – | – | Oui, élèves de ses classes | – | – | Oui | – |
| Justifier une absence | – | **Oui, pour ses enfants** | – | – | – | – | – |
| Valider une justification | – | – | Oui, élèves de ses classes | – | Oui | Oui | – |
| Encaisser un paiement, relancer | – | – | – | **Oui** | Consultation | Oui | – |
| Inscriptions, dossiers élèves | – | Pré-inscription en ligne | – | **Oui** | Consultation | Oui | – |
| Classes, matières, salles, emploi du temps | – | – | – | – | Consultation | **Oui** | – |
| Comptes utilisateurs | – | – | – | – | Consultation | **Oui** | – |
| Annonces | – | – | – | – | **Oui** | **Oui** | – |
| Module BI | – | – | – | Finances | **Oui** | **Oui** | Vue comparative |
| Établissements (SaaS) | – | – | – | – | – | – | **Oui** |

## Inscription d'un nouvel établissement

1. **Demande** (bouton « Inscrire mon établissement » sur la page de connexion, ou « Nouvel établissement » dans la console éditeur) : informations de l'école, responsable de la demande et **tout le personnel** – au moins un administrateur, un directeur, un comptable et un enseignant. Les élèves et les parents ne sont **jamais** déclarés à cette étape : ils sont inscrits ensuite par l'établissement.
2. **En attente** : l'établissement et ses comptes existent mais sont **inactifs** ; il n'apparaît pas sur la page de connexion et personne ne peut s'y connecter. Le super-administrateur est notifié ; le demandeur reçoit un accusé de réception.
3. **Validation par le super-administrateur** (console « Établissements », demandes en attente) : il examine le dossier et le personnel, puis :
   - **valide** : comptes activés, mot de passe temporaire envoyé par e-mail à chaque membre (affiché une seule fois au super-administrateur, téléchargeable en CSV), grille tarifaire par défaut, et l'établissement **apparaît sur la page de connexion** ;
   - ou **refuse** avec un motif envoyé au demandeur (comptes supprimés, e-mails libérés pour une nouvelle demande).
4. **Connexion** : l'utilisateur choisit son établissement ; un compte ne peut se connecter qu'à son propre établissement.

## Règles complémentaires

- **Notes archivées** : les notes d'une année scolaire terminée ne peuvent plus être modifiées.
- **Évaluations** : pas pendant les vacances, pas de chevauchement pour une même classe, au plus 2 par jour et par classe.
- **Devoirs rendus** : remplaçables jusqu'à la date limite ; un travail déjà corrigé n'est plus modifiable.
- **Messages envoyés et annonces publiées** : immuables (correctif publié en cas d'erreur).
- **Éditeur SaaS (super-administrateur)** : gère les établissements et consulte les données d'un établissement en mode assistance (tableaux de bord, journal, impayés), **sans pouvoir rien modifier** (notes, paiements, messages…).
- **Traçabilité** : chaque création, modification et suppression est enregistrée dans le journal d'audit avec les anciennes et nouvelles valeurs.

## Cohérence des données (`server/lib/logique.js`)

| Domaine | Règles vérifiées par le serveur |
|---|---|
| Matières | Nom unique par niveau ; enseignée seulement aux niveaux choisis ; coefficient 0,5 à 10 ; séances hebdomadaires de cours, TD et TP |
| Classes | Section = lettre A à H ; niveau + section uniques dans l’année ; un titulaire par classe ; capacité ≤ salle et ≥ effectif |
| Salles | Nom unique ; indisponible = non utilisable |
| Emploi du temps | 07:30–18:30, 30 min à 3 h ; matière au programme du niveau ; volume hebdomadaire et service de l’enseignant respectés ; salle adaptée ; cours en classe entière, TD/TP possibles par groupe ; les deux groupes peuvent avoir cours en même temps |
| Élèves | Âge compatible avec le niveau ; pas de double inscription ; groupe de TD automatique ; départ daté et motivé |
| Notes | Trimestre commencé ; quart de point ; matière au programme |
| Absences | Ni futures, ni dimanche, ni vacances, ni en double |
| Devoirs, évaluations | Jamais dans le passé ; pas d’évaluation le dimanche |
| Supports (cours, TD, TP) | Publiés par l’enseignant de la matière dans ses classes ; visibles par les élèves et parents de la classe et la direction |
| Finances | Paiement ≤ reste dû ; ni paiement ni dépense dans le futur |
| Remplacements | Remplaçant différent de l’absent et présent ce jour-là |
