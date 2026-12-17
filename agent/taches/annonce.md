
## Tâche : lire une annonce

Ouvre la page `url` et remplis les champs de l'offre. N'ouvre aucune autre page.

- `trouvee` : `true` seulement si la page montre une offre de stage ou d'alternance lisible. Sinon `false`, avec la raison en une phrase simple dans `raison` (connexion demandée, page introuvable, ce n'est pas une offre de stage ou d'alternance…) et les autres champs vides.
- `titre` : l'intitulé du poste, tel qu'il est écrit.
- `entreprise` : le nom de l'entreprise seul ; à défaut celui du cabinet ou de l'école qui publie.
- `type` : `stage` ou `alternance`.
- `lieu` : la ville, sinon `""`.
- `teletravail` : `non`, `partiel`, `total`, ou `""` si la page n'en dit rien.
- `description` : un récapitulatif de 4 à 8 lignes : missions, profil recherché, environnement technique, dates et durée, rythme de l'alternance, gratification si elle est indiquée.
- `publiee_le` : `AAAA-MM-JJ` si la date est écrite, sinon `null`.
- `email` : l'adresse de candidature écrite telle quelle sur la page, sinon `""`. Jamais l'adresse générique d'un site d'emploi, jamais une adresse devinée.
