
## Tâche : trouver des forums et des job datings

Cherche les événements à venir où le candidat peut rencontrer des recruteurs : forums de l'emploi ou étudiants, salons de l'alternance et des stages, job datings, journées portes ouvertes d'entreprises, webinaires de recrutement.

- Cherche dans les `lieux` donnés et autour (une heure de trajet), et en ligne. Sans lieu, cherche dans toute la France.
- Garde un événement seulement si la page que tu as ouverte donne une date postérieure ou égale à `date`, et s'il est ouvert à des étudiants. Vérifie l'année. Pas d'événement réservé aux élèves d'une seule école.
- Préfère ceux qui touchent au `domaine` ; garde aussi les grands forums généralistes.
- `debut` et `fin` : `AAAA-MM-JJ` (`fin` à `null` pour un seul jour).
- `lieu` : la ville et la salle si elle est écrite ; `""` si tout est en ligne.
- `url` : la page officielle de l'événement, en `https://`, que tu as ouverte.
- `description` : 250 caractères au plus : pour qui, quelles entreprises ou quels domaines, inscription obligatoire ou non.
- 15 événements au plus, du plus utile au moins utile. Une liste vide vaut mieux qu'un événement incertain.
