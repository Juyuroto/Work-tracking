
## Tâche : étudier des entreprises pour une candidature spontanée

Pour chaque entreprise de la liste :

1. Trouve son site officiel avec une recherche sur son nom et sa ville. Vérifie que c'est bien elle (activité, ville ou SIREN dans les mentions légales) : beaucoup d'entreprises ont le même nom. Jamais un annuaire, un agrégateur ou un réseau social.
2. Ouvre au plus 3 pages de ce site : accueil, puis Recrutement, Carrières, Contact ou Mentions légales.

- `site` : l'adresse du site officiel en `https://`, sinon `""`.
- `email` : une adresse écrite telle quelle sur ce site et de son domaine : recrutement ou RH, sinon le contact général. Jamais le support client, la presse, le DPO ni l'hébergeur. Jamais une adresse devinée ou construite. Sinon `""`.
- `pertinence` : 5 son activité colle au domaine et au CV du candidat et elle semble accueillir des stagiaires, des alternants ou recruter ; 4 son activité colle ; 3 possible ; 2 peu probable ; 1 hors sujet ou entreprise sans activité visible.
- `pourquoi` : 1 ou 2 phrases, 250 caractères au plus : ce que fait l'entreprise et pourquoi le candidat peut l'intéresser. Seulement ce que tu as lu.
- Réponds pour toutes les entreprises, avec leur `id` exact.
