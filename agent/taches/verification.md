
## Tâche : vérifier si des offres sont encore ouvertes

Ouvre l'`url` de chaque offre, une seule fois chacune.

- `expiree` : la page dit clairement que l'offre est pourvue, expirée, fermée ou retirée, ou elle n'existe plus (erreur 404 ou 410).
- `ouverte` : la page montre l'offre et permet encore de postuler.
- `inconnue` : tout autre cas (page bloquée, connexion demandée, page vide, redirection vers une liste, doute). Au moindre doute, mets `inconnue`.
- `raison` : 120 caractères au plus, ce que tu as vu.
- Réponds pour toutes les offres, avec leur `id` exact dans `offre_id`.
