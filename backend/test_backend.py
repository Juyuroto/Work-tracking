import os
import tempfile
import unittest

from fastapi import HTTPException
from pydantic import ValidationError

import main
import stockage
from modeles import ContactEntree, OffreManuelle, OffreModif, PasseEntree, normaliser_url


def offre(url="https://exemple.fr/job", **extra):
    return {"url": url, "titre": "Dev", "entreprise": "Acme", "type": "stage", **extra}


class Base(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.ancien = os.environ.get("DATA_DIR")
        os.environ["DATA_DIR"] = self.tmp.name

    def tearDown(self):
        if self.ancien is None:
            del os.environ["DATA_DIR"]
        else:
            os.environ["DATA_DIR"] = self.ancien
        self.tmp.cleanup()


class TestOffres(Base):
    def test_valeurs_par_defaut(self):
        self.assertEqual(main.lister_offres(), [])
        self.assertEqual(main.lire_recherche()["type"], "les_deux")

    def test_url_http_https_seulement(self):
        for mauvaise in ("javascript:alert(1)", "ftp://a.fr/x", "https://", "pas une url", "//a.fr"):
            with self.assertRaises(ValidationError, msg=mauvaise):
                OffreManuelle(**offre(url=mauvaise))
        OffreManuelle(**offre(url="HTTP://A.fr/x"))

    def test_normalisation(self):
        self.assertEqual(normaliser_url("HTTPS://Exemple.FR/Job/?a=1#frag"), "https://exemple.fr/Job?a=1")

    def test_champs_vides_ou_trop_longs(self):
        with self.assertRaises(ValidationError):
            OffreManuelle(**offre(titre="   "))
        with self.assertRaises(ValidationError):
            OffreManuelle(**offre(titre="x" * 301))
        self.assertEqual(OffreManuelle(**offre(titre="  Dev  ")).titre, "Dev")
        with self.assertRaises(ValidationError):
            OffreManuelle(**offre(teletravail="parfois"))

    def test_ajout_manuel_et_doublon(self):
        cree = main.ajouter_offre(OffreManuelle(**offre()))
        self.assertEqual(cree["statut"], "enregistree")
        self.assertEqual(cree["publiee_le"], None)
        with self.assertRaises(HTTPException) as e:
            main.ajouter_offre(OffreManuelle(**offre(url="https://EXEMPLE.fr/job/#x")))
        self.assertEqual(e.exception.status_code, 409)

    def test_statut_notes_et_suppression(self):
        o = main.ajouter_offre(OffreManuelle(**offre()))
        maj = main.modifier_offre(o["id"], OffreModif(statut="postulee"))
        self.assertEqual(maj["statut"], "postulee")
        maj = main.modifier_offre(o["id"], OffreModif(notes="rappeler"))
        self.assertEqual((maj["statut"], maj["notes"]), ("postulee", "rappeler"))
        with self.assertRaises(ValidationError):
            OffreModif(statut="inconnu")
        main.supprimer_offre(o["id"])
        self.assertEqual(main.lister_offres(), [])
        for f in (lambda: main.modifier_offre("x", OffreModif()), lambda: main.supprimer_offre("x")):
            with self.assertRaises(HTTPException) as e:
                f()
            self.assertEqual(e.exception.status_code, 404)


class TestAgent(Base):
    def passe(self, offres, statut="ok"):
        return main.enregistrer_passe(PasseEntree(statut=statut, resume="r", offres=offres))

    def test_dedoublonnage_et_invalides(self):
        main.ajouter_offre(OffreManuelle(**offre(url="https://a.fr/1")))
        res = self.passe([
            offre(url="https://a.fr/1/"),
            offre(url="https://a.fr/2"),
            offre(url="https://A.fr/2#x"),
            offre(url="javascript:alert(1)"),
            {"titre": "sans url"},
            offre(url="https://a.fr/3", publiee_le="pas une date"),
            offre(url="https://a.fr/4", publiee_le="2026-03-01"),
        ])
        self.assertEqual(res, {"ajoutees": 3, "ignorees": 4})
        offres = {o["url"]: o for o in main.lister_offres()}
        self.assertEqual(offres["https://a.fr/2"]["statut"], "nouvelle")
        self.assertIsNone(offres["https://a.fr/3"]["publiee_le"])
        self.assertEqual(offres["https://a.fr/4"]["publiee_le"], "2026-03-01")
        derniere = main.lire_recherche()["derniere_passe"]
        self.assertEqual((derniere["statut"], derniere["ajoutees"], derniere["resume"]), ("ok", 3, "r"))

    def test_element_non_objet_ignore(self):
        res = self.passe([offre(), "texte", 3, None, [1]])
        self.assertEqual(res, {"ajoutees": 1, "ignorees": 4})

    def test_limite_500(self):
        with self.assertRaises(ValidationError):
            PasseEntree(statut="ok", offres=[{}] * 501)

    def test_demande_prise_une_seule_fois(self):
        self.assertEqual(main.prendre_demande(), {"demandee": False})
        self.assertTrue(main.lancer_recherche()["demande_en_attente"])
        self.assertEqual(main.prendre_demande(), {"demandee": True})
        self.assertEqual(main.prendre_demande(), {"demandee": False})
        self.assertFalse(main.lire_recherche()["demande_en_attente"])

    def test_mise_a_jour_recherche_garde_etat(self):
        main.lancer_recherche()
        res = main.modifier_recherche(main.RechercheEntree(domaine=" info ", type="stage", lieux="", mots_cles=""))
        self.assertEqual(res["domaine"], "info")
        self.assertTrue(res["demande_en_attente"])


class TestContacts(Base):
    def test_crud(self):
        b = main.ajouter_contact(ContactEntree(nom="bob"))
        a = main.ajouter_contact(ContactEntree(nom="Alice", email="a@b.fr", linkedin="https://linkedin.com/in/a"))
        self.assertEqual([c["nom"] for c in main.lister_contacts()], ["Alice", "bob"])
        maj = main.remplacer_contact(b["id"], ContactEntree(nom="Bob", poste="RH"))
        self.assertEqual((maj["nom"], maj["poste"], maj["id"]), ("Bob", "RH", b["id"]))
        main.supprimer_contact(a["id"])
        self.assertEqual(len(main.lister_contacts()), 1)
        for f in (lambda: main.remplacer_contact("x", ContactEntree(nom="n")), lambda: main.supprimer_contact("x")):
            with self.assertRaises(HTTPException) as e:
                f()
            self.assertEqual(e.exception.status_code, 404)

    def test_validation(self):
        for mauvais in ({"nom": ""}, {"nom": "n", "email": "a b@c.fr"}, {"nom": "n", "email": "abc"},
                        {"nom": "n", "linkedin": "javascript:x"}):
            with self.assertRaises(ValidationError, msg=mauvais):
                ContactEntree(**mauvais)


class TestStockage(Base):
    def test_fichier_illisible_non_ecrase(self):
        chemin = os.path.join(self.tmp.name, "offres.json")
        for contenu in ("{pas du json", '{"a": 1}'):
            with open(chemin, "w") as f:
                f.write(contenu)
            for f in (main.lister_offres, lambda: main.ajouter_offre(OffreManuelle(**offre()))):
                with self.assertRaises(HTTPException) as e:
                    f()
                self.assertEqual(e.exception.status_code, 500)
                self.assertEqual(e.exception.detail, "Fichier de données illisible : offres.json")
            with open(chemin) as f:
                self.assertEqual(f.read(), contenu)

    def test_ecriture_atomique_sans_residu(self):
        main.ajouter_contact(ContactEntree(nom="x"))
        self.assertEqual(os.listdir(self.tmp.name), ["contacts.json"])


if __name__ == "__main__":
    unittest.main()
