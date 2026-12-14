import { useState } from 'react'
import Button from '../Button'
import ConfirmDialog from '../ConfirmDialog'
import Dialog from '../Dialog'
import Interrupteur from './Interrupteur'
import CarteSource from './CarteSource'
import FormulaireSource from './FormulaireSource'
import SectionParametres from './SectionParametres'
import SitesExclus from './SitesExclus'
import '../../styles/SourcesSection.css'

export default function SourcesSection({ parametres, etat, sauver }) {
  const [edition, setEdition] = useState(null)
  const [suppression, setSuppression] = useState(null)
  const { sources, sources_exclues: exclus, recherche_large: large } = parametres

  const enregistrerSources = (suivantes, options) => sauver('sources', { sources: suivantes }, options)

  return (
    <SectionParametres
      id="sources"
      titre="Sources de recherche"
      icone="recherche"
      description="Les sites où la veille cherche les offres."
      etat={etat}
    >
      {sources.length === 0 ? (
        <p className="texte-secondaire">Aucune source : ajoutes-en une ci-dessous.</p>
      ) : (
        <ul className="sources__liste">
          {sources.map((source) => (
            <CarteSource
              key={source.url}
              source={source}
              onBascule={(active) =>
                enregistrerSources(sources.map((s) => (s === source ? { ...s, active } : s))).catch(() => {})
              }
              onModifier={() => setEdition(source)}
              onSupprimer={() => setSuppression(source)}
            />
          ))}
        </ul>
      )}

      <div className="sources__ajout">
        <h3>Ajouter une source</h3>
        <FormulaireSource
          id="source-ajout"
          avecBouton
          onEnvoyer={(nouvelle) => enregistrerSources([...sources, { ...nouvelle, active: true }], { local: true })}
        />
      </div>

      <SitesExclus
        exclus={exclus}
        onChange={(suivants, options) => sauver('sources', { sources_exclues: suivants }, options)}
      />

      <div className="sources__large">
        <Interrupteur
          actif={large}
          onChange={(valeur) => sauver('sources', { recherche_large: valeur }).catch(() => {})}
          aria-describedby="sources-large-aide"
        >
          Chercher aussi en dehors de ces sources (sites d’écoles, pages carrières)
        </Interrupteur>
        <p id="sources-large-aide" className="texte-secondaire">
          La veille élargit la recherche au-delà de la liste ci-dessus.
        </p>
      </div>

      <p className="sources__note texte-secondaire">
        Les changements sont pris en compte à la prochaine passe de veille. Les critères de recherche (domaines,
        lieux, mots-clés, fréquence) se règlent dans la <a href="#/offres">page Offres</a>.
      </p>

      {edition && (
        <Dialog
          title="Modifier la source"
          onClose={() => setEdition(null)}
          footer={
            <>
              <Button variant="tertiary" onClick={() => setEdition(null)}>
                Annuler
              </Button>
              <Button type="submit" form="source-edition">
                Enregistrer
              </Button>
            </>
          }
        >
          <FormulaireSource
            id="source-edition"
            initial={edition}
            onEnvoyer={async (modifiee) => {
              await enregistrerSources(sources.map((s) => (s === edition ? { ...modifiee, active: s.active } : s)), {
                local: true,
              })
              setEdition(null)
            }}
          />
        </Dialog>
      )}

      {suppression && (
        <ConfirmDialog
          title="Supprimer cette source ?"
          text={`La veille ne cherchera plus sur ${suppression.nom}.`}
          onCancel={() => setSuppression(null)}
          onConfirm={() => {
            enregistrerSources(sources.filter((s) => s !== suppression)).catch(() => {})
            setSuppression(null)
          }}
        />
      )}
    </SectionParametres>
  )
}
