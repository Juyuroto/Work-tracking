import os
import tempfile
from datetime import datetime, timedelta, timezone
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

    def test_annuler_demande_en_attente(self):
        main.lancer_recherche()
        res = main.annuler_recherche()
        self.assertEqual((res["demande_en_attente"], res["annulation_demandee"]), (False, True))
        self.assertEqual(main.prendre_demande(), {"demandee": False})
        self.assertEqual(main.lire_annulation(), {"annulee": True})

    def test_annuler_pendant_une_passe(self):
        main.lancer_recherche()
        self.assertTrue(main.prendre_demande()["demandee"])
        self.assertEqual(main.lire_annulation(), {"annulee": False})
        main.annuler_recherche()
        self.assertEqual(main.lire_annulation(), {"annulee": True})
        self.assertEqual(main.lire_annulation(), {"annulee": True})
        self.passe([], statut="annulee")
        self.assertEqual(main.lire_annulation(), {"annulee": False})
        self.assertEqual(main.lire_recherche()["derniere_passe"]["statut"], "annulee")

    def test_drapeau_remis_a_la_prise(self):
        main.annuler_recherche()
        main.lancer_recherche()
        self.assertTrue(main.prendre_demande()["demandee"])
        self.assertFalse(main.lire_recherche()["annulation_demandee"])

    def test_drapeau_absent_du_fichier(self):
        stockage.ecrire_json_atomique({"domaine": "x"}, os.path.join(self.tmp.name, "recherche.json"))
        self.assertEqual(main.lire_annulation(), {"annulee": False})

    def regler(self, intervalle=8, domaine="info", il_y_a=None):
        main.modifier_recherche(main.RechercheEntree(domaine=domaine, type="stage", lieux="", mots_cles="", intervalle_heures=intervalle))
        if il_y_a is not None:
            le = (datetime.now(timezone.utc) - timedelta(hours=il_y_a)).isoformat()
            stockage.modifier("recherche.json", lambda r: r.update(passe_prise_le=None, derniere_passe={"le": le, "statut": "ok", "ajoutees": 0, "resume": ""}))

    def test_passe_automatique(self):
        self.regler()
        self.assertTrue(main.prendre_demande()["demandee"])
        self.regler(il_y_a=9)
        self.assertTrue(main.prendre_demande()["demandee"])
        self.regler(il_y_a=1)
        self.assertFalse(main.prendre_demande()["demandee"])
        stockage.modifier("recherche.json", lambda r: (r["derniere_passe"].update(le="n'importe quoi"), r.update(passe_prise_le=None)))
        self.assertTrue(main.prendre_demande()["demandee"])

    def test_passe_prise_jamais_postee(self):
        self.regler()
        self.assertTrue(main.prendre_demande()["demandee"])
        self.assertFalse(main.prendre_demande()["demandee"])
        main.lancer_recherche()
        self.assertTrue(main.prendre_demande()["demandee"])
        self.assertIsNotNone(main.lire_recherche()["passe_prise_le"])

    def test_date_naive(self):
        self.regler(il_y_a=1)
        le = (datetime.now(timezone.utc) - timedelta(hours=1)).replace(tzinfo=None).isoformat()
        stockage.modifier("recherche.json", lambda r: r["derniere_passe"].update(le=le))
        self.assertFalse(main.prendre_demande()["demandee"])
        le = (datetime.now(timezone.utc) - timedelta(hours=9)).replace(tzinfo=None).isoformat()
        stockage.modifier("recherche.json", lambda r: r["derniere_passe"].update(le=le))
        self.assertTrue(main.prendre_demande()["demandee"])

    def test_put_ne_touche_pas_passe_prise_le(self):
        self.regler()
        main.prendre_demande()
        avant = main.lire_recherche()["passe_prise_le"]
        main.modifier_recherche(main.RechercheEntree(domaine="z", type="stage", lieux="", mots_cles="", intervalle_heures=4, passe_prise_le="2000-01-01"))
        self.assertEqual(main.lire_recherche()["passe_prise_le"], avant)

    def test_pas_de_passe_auto_intervalle_zero_ou_domaine_vide(self):
        self.regler(intervalle=0)
        self.assertFalse(main.prendre_demande()["demandee"])
        self.regler(intervalle=8, domaine="   ")
        self.assertFalse(main.prendre_demande()["demandee"])

    def test_demande_manuelle_prioritaire(self):
        self.regler(intervalle=0, domaine="")
        main.lancer_recherche()
        self.assertTrue(main.prendre_demande()["demandee"])
        self.assertFalse(main.prendre_demande()["demandee"])

    def test_intervalle(self):
        self.assertEqual(main.lire_recherche()["intervalle_heures"], 8)
        stockage.ecrire_json_atomique({"domaine": "x"}, os.path.join(self.tmp.name, "recherche.json"))
        r = main.lire_recherche()
        self.assertEqual((r["domaine"], r["intervalle_heures"], r["type"]), ("x", 8, "les_deux"))
        for v in (-1, 169):
            with self.assertRaises(ValidationError):
                main.RechercheEntree(domaine="", type="stage", lieux="", mots_cles="", intervalle_heures=v)
        main.modifier_recherche(main.RechercheEntree(domaine="", type="stage", lieux="", mots_cles="", intervalle_heures=24))
        res = main.modifier_recherche(main.RechercheEntree(domaine="y", type="stage", lieux="", mots_cles=""))
        self.assertEqual(res["intervalle_heures"], 24)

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
