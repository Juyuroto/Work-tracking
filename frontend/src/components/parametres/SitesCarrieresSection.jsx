import { useState } from 'react'
import Button from '../Button'
import ConfirmDialog from '../ConfirmDialog'
import Dialog from '../Dialog'
import CarteSource from './CarteSource'
import FormulaireSource from './FormulaireSource'
import SectionParametres from './SectionParametres'
import '../../styles/SourcesSection.css'

export default function SitesCarrieresSection({ parametres, etat, sauver }) {
  const [edition, setEdition] = useState(null)
  const [suppression, setSuppression] = useState(null)
  const sites = parametres.sites_carrieres

  const enregistrer = (suivants, options) => sauver('sites', { sites_carrieres: suivants }, options)
  const modifier = (site, changement) =>
    enregistrer(sites.map((s) => (s === site ? { ...s, ...changement } : s))).catch(() => {})

  return (
    <SectionParametres
      id="sites"
      titre="Sites carrières"
      icone="externe"
      description="Quand tu enregistres une offre d’un de ces sites, Claude prépare le formulaire de candidature. Ta candidature ne part pas tant que tu n’as pas validé ; sur les portails en plusieurs étapes, tes réponses peuvent être enregistrées en brouillon sur le site."
      etat={etat}
    >
      {sites.length === 0 ? (
        <p className="texte-secondaire">Aucun site carrières : ajoutes-en un ci-dessous.</p>
      ) : (
        <ul className="sources__liste">
          {sites.map((site) => (
            <CarteSource
              key={site.url}
              source={site}
              onBascule={(active) => modifier(site, { active })}
              onCompte={(compte) => modifier(site, { compte })}
              onModifier={() => setEdition(site)}
              onSupprimer={() => setSuppression(site)}
            />
          ))}
        </ul>
      )}

      <div className="sources__ajout">
        <h3>Ajouter un site carrières</h3>
        <FormulaireSource
          id="site-ajout"
          avecBouton
          onEnvoyer={(nouveau) => enregistrer([...sites, { ...nouveau, active: true, compte: false }], { local: true })}
        />
      </div>

      <p className="sources__note texte-secondaire">
        Si « Postuler » mène à un portail sur un autre site (SuccessFactors, Workday…), ajoute aussi ce portail ici, avec
        « Demande un compte » si tu y as un compte. Les identifiants se mettent sur le serveur, jamais dans l’app (voir
        docs/installation.md).
      </p>

      {edition && (
        <Dialog
          title="Modifier le site carrières"
          onClose={() => setEdition(null)}
          footer={
            <>
              <Button variant="tertiary" onClick={() => setEdition(null)}>
                Annuler
              </Button>
              <Button type="submit" form="site-edition">
                Enregistrer
              </Button>
            </>
          }
        >
          <FormulaireSource
            id="site-edition"
            initial={edition}
            onEnvoyer={async (modifie) => {
              await enregistrer(sites.map((s) => (s === edition ? { ...s, ...modifie } : s)), { local: true })
              setEdition(null)
            }}
          />
        </Dialog>
      )}

      {suppression && (
        <ConfirmDialog
          title="Supprimer ce site ?"
          text={`Claude ne préparera plus les formulaires de ${suppression.nom}.`}
          onCancel={() => setSuppression(null)}
          onConfirm={() => {
            enregistrer(sites.filter((s) => s !== suppression)).catch(() => {})
            setSuppression(null)
          }}
        />
      )}
    </SectionParametres>
  )
}
