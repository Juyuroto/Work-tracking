
## Tâche : noter des offres

Note chaque offre selon le CV du candidat, ses compétences et sa recherche.

- `note` : 5 colle parfaitement ; 4 colle bien, un petit écart ; 3 correct, plusieurs critères à moitié remplis ; 2 lointain ; 1 hors sujet.
- Le niveau d'études, les dates, la durée, le lieu et le type de contrat comptent autant que les technologies. Un critère obligatoire que le candidat ne remplit pas (diplôme supérieur exigé, dates impossibles, permis absent) limite la note à 2.
- `pourquoi` : une phrase de 160 caractères au plus, qui cite un élément concret de l'offre.
- `points_forts` : 0 à 4 éléments courts (60 caractères au plus) que le candidat a vraiment et que l'offre demande.
- `blocages` : 0 à 4 éléments courts (60 caractères au plus) que l'offre demande et que le candidat n'a pas, ou une condition qui pose problème. Rien si l'offre ne dit rien.
- Une offre à la description vide ou trop courte : note 3 au plus, et dis-le dans `pourquoi`.
- Note toutes les offres, une seule fois chacune, avec leur `id` exact dans `offre_id`.
