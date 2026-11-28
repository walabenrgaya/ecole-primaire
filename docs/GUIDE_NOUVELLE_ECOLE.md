# Mettre en route une nouvelle école

Chaque étape est réalisée par **son responsable**, dans cet ordre. L'accueil du personnel affiche l'avancement (« Mise en route de l'établissement »). Les droits sont vérifiés par le serveur.

| # | Étape | Responsable | Où |
|---|---|---|---|
| 0 | Demande d'inscription avec tout le personnel | Responsable de l'école | Page de connexion → *Inscrire mon établissement* |
| 0 | Validation de l'école | **Super-admin** | Console → *Demandes en attente* |
| 1 | Salles | **Administrateur** | Scolarité → Salles |
| 2 | Matières : *Charger le programme type* (niveaux, coefficients, séances de cours, TD et TP), puis choisir les référents | **Administrateur** | Scolarité → Matières |
| 3 | Classes (capacité, titulaire) | **Administrateur** | Scolarité → Classes |
| 4 | Emploi du temps : bouton *Générer* ou saisie manuelle | **Administrateur** | Scolarité → Emploi du temps |
| 5 | Grille tarifaire | **Comptable** | Finances → Paiements → *Grille tarifaire* |
| 6 | Inscription des élèves | **Comptable / secrétariat** (ou administrateur) | Scolarité → Inscriptions en ligne, ou Élèves |
| 7 | Comptes des élèves | **Administrateur** | Administration → Comptes & personnel |
| 8 | Vacances, événements, examens | **Directeur** (ou administrateur) | Pédagogie → Calendrier |
| 9 | Dépôt des cours, TD, TP et révisions | **Enseignant** | Pédagogie → Cours & TD |
| 9 | Devoirs, contrôles, notes, absences | **Enseignant** (ses matières et ses classes) | Pédagogie |
| 10 | Dépôt des devoirs | **Élève** | Pédagogie → Devoirs |
| 11 | Justification d'absence, suivi | **Parent** | Pédagogie → Absences |
| 12 | Paiements, relances, dépenses | **Comptable** (ou administrateur) | Finances → Paiements |

## L'emploi du temps pas à pas (administrateur)

Prérequis : au moins une salle, une matière, une classe et un enseignant.

1. Scolarité → **Emploi du temps**, vue **Par classe**, choisir la classe.
2. Cliquer sur **Générer** : les séances du programme sont placées sans conflit ; celles qui ne peuvent pas l’être sont listées avec la raison.
3. Pour une saisie manuelle : cliquer sur un **+** ou sur **Planifier une séance**, puis choisir jour, heures, matière, type (Cours, TD, TP, Soutien), public (classe entière ou groupe), **enseignant** (seuls les comptes enseignants sont acceptés) et salle, puis **Enregistrer**.
4. Pour modifier ou supprimer, cliquer sur la séance.

Le serveur refuse un cours si la classe, l'enseignant ou la salle est déjà occupé. L'emploi du temps est essentiel : **il détermine les matières et les classes que chaque enseignant peut noter**. Il apparaît aussitôt chez l'enseignant, l'élève et ses parents.

## Comptes parents et élèves

- **Parent** : créé automatiquement à la validation d'une pré-inscription (mot de passe temporaire affiché), ou par l'administrateur.
- **Élève** : créé par l'administrateur, obligatoirement rattaché à un dossier élève (un seul compte par dossier).

## Vérification automatique

`node server/scripts/test_nouvelle_ecole.js http://localhost:5000` ouvre une école de test et fait réaliser chaque fonctionnalité par son responsable, puis vérifie qu'un autre rôle est refusé (173 contrôles). Base locale uniquement ; l'école de test est supprimée à la fin.
