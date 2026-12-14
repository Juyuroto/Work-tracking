import asyncio
import email
import glob
import hashlib
import imaplib
import os
import tempfile
import threading
from email.message import EmailMessage
from io import BytesIO
from unittest import mock
from datetime import datetime, timedelta, timezone
import unittest

from fastapi import HTTPException
from pydantic import ValidationError

from fpdf import FPDF
from pypdf import PdfReader, PdfWriter
from pypdf.generic import ContentStream, DecodedStreamObject, DictionaryObject, NameObject, NumberObject, ArrayObject, RectangleObject

import boite
import documents
import main
import stockage
from modeles import (
    AgentLettreEntree,
    BrouillonEntree,
    ContactEntree,
    EnvoiEntree,
    LettreEntree,
    OffreManuelle,
    OffreModif,
    ParametresEntree,
    PasseEntree,
    ProfilEntree,
    normaliser_url,
)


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

    def test_email_manuel_et_ancienne_offre(self):
        with self.assertRaises(ValidationError):
            OffreManuelle(**offre(email="pas un mail"))
        self.assertEqual(OffreManuelle(**offre(email="rh@a.fr")).email, "rh@a.fr")
        stockage.modifier("offres.json", lambda o: o.append({"id": "x", "url": "https://a.fr/x", "titre": "T", "entreprise": "E", "type": "stage", "statut": "nouvelle", "trouvee_le": "2026-01-01T00:00:00+00:00", "notes": ""}))
        self.assertEqual(main.lister_offres()[0]["id"], "x")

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

    def test_email_agent(self):
        res = self.passe([
            offre(url="https://a.fr/1", email="rh@a.fr"),
            offre(url="https://a.fr/2", email="pas un mail"),
            offre(url="https://a.fr/3"),
        ])
        self.assertEqual(res, {"ajoutees": 3, "ignorees": 0})
        emails = {o["url"]: o["email"] for o in main.lister_offres()}
        self.assertEqual(emails, {"https://a.fr/1": "rh@a.fr", "https://a.fr/2": "", "https://a.fr/3": ""})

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


class FausseRequete:
    def __init__(self, corps):
        self.corps = corps
        self.headers = {"content-length": str(len(corps))}

    async def body(self):
        return self.corps


def pdf_exemple(texte):
    pdf = FPDF()
    pdf.add_page()
    pdf.set_font("Helvetica", size=12)
    pdf.cell(0, 10, texte)
    return bytes(pdf.output())


ENV_SMTP = {"SMTP_HOST": "smtp.exemple.fr", "SMTP_USER": "alain@exemple.fr", "SMTP_PASSWORD": "secret"}


class TestLettres(Base):
    def setUp(self):
        super().setUp()
        self.id = main.ajouter_offre(OffreManuelle(**offre(entreprise="Société Générale")))["id"]
        main.modifier_profil(ProfilEntree(nom="Alain Dupont", lettre_modele="Bonjour [Entreprise]", cv_modele="# Alain"))

    def demander(self):
        main.demander_lettre(self.id)
        return main.prendre_demande_lettre()

    def agent(self, jeton, brut, statut="en_cours", erreur=""):
        return main.enregistrer_lettre_agent(self.id, AgentLettreEntree(jeton=jeton, brut=brut, statut=statut, erreur=erreur))

    def lettre_prete(self):
        d = self.demander()
        self.agent(d["jeton"], "=== LETTRE ===\nBonjour œuvre\n=== CV ===\n# Alain\n## Études\n- Master\ntexte", "prete")

    def test_profil_et_cv(self):
        profil = main.lire_profil()
        self.assertEqual((profil["nom"], profil["cv_pdf"], profil["expediteur"]), ("Alain Dupont", False, None))
        self.assertNotIn("envois", profil)
        with self.assertRaises(HTTPException) as e:
            main.lire_cv()
        self.assertEqual(e.exception.status_code, 404)
        res = asyncio.run(main.envoyer_cv(FausseRequete(pdf_exemple("Mon parcours")), "a/b:mon cv.pdf"))
        self.assertTrue(res["cv_pdf"])
        self.assertEqual(res["cv_nom"], "a b mon cv.pdf")
        self.assertIn("Mon parcours", res["cv_modele"])
        self.assertTrue(main.lire_cv().body.startswith(b"%PDF"))
        for corps, code in ((b"pas un pdf", 400), (b"%PDF-" + b"0" * main.TAILLE_CV_MAX, 413)):
            with self.assertRaises(HTTPException) as e:
                asyncio.run(main.envoyer_cv(FausseRequete(corps), "x.pdf"))
            self.assertEqual(e.exception.status_code, code)
        self.assertEqual(os.listdir(self.tmp.name).count("cv.pdf"), 1)

    def test_expediteur(self):
        with mock.patch.dict(os.environ, {**ENV_SMTP, "MAIL_FROM": "moi@exemple.fr"}):
            self.assertEqual(main.lire_profil()["expediteur"], "moi@exemple.fr")
        with mock.patch.dict(os.environ, ENV_SMTP):
            self.assertEqual(main.lire_profil()["expediteur"], "alain@exemple.fr")

    def test_demande_sans_modele(self):
        main.modifier_profil(ProfilEntree(nom="", lettre_modele="", cv_modele=""))
        with self.assertRaises(HTTPException) as e:
            main.demander_lettre(self.id)
        self.assertEqual(e.exception.status_code, 400)

    def test_demande_sans_modele_de_lettre(self):
        main.modifier_profil(ProfilEntree(nom="", lettre_modele="", cv_modele="# Alain"))
        self.assertEqual(main.demander_lettre(self.id)["statut"], "demandee")

    def test_lettre_pdf(self):
        self.assertEqual((main.lire_profil()["lettre_pdf"], main.lire_profil()["lettre_nom"]), (False, ""))
        with self.assertRaises(HTTPException) as e:
            main.lire_lettre_modele()
        self.assertEqual(e.exception.status_code, 404)
        res = asyncio.run(main.envoyer_lettre_modele(FausseRequete(pdf_exemple("Madame Monsieur")), "ma lettre.pdf"))
        self.assertEqual((res["lettre_pdf"], res["lettre_nom"]), (True, "ma lettre.pdf"))
        self.assertTrue(res["lettre_le"])
        self.assertIn("Madame Monsieur", res["lettre_modele"])
        self.assertEqual(res["cv_modele"], "# Alain")
        self.assertTrue(main.lire_lettre_modele().body.startswith(b"%PDF"))
        for corps, code in ((b"pas un pdf", 400), (b"%PDF-" + b"0" * main.TAILLE_CV_MAX, 413)):
            with self.assertRaises(HTTPException) as e:
                asyncio.run(main.envoyer_lettre_modele(FausseRequete(corps), "x.pdf"))
            self.assertEqual(e.exception.status_code, code)

    def test_nom_depuis_le_cv(self):
        main.modifier_profil(ProfilEntree(nom="", lettre_modele="", cv_modele="# Alain"))
        d = self.demander()
        self.agent(d["jeton"], "=== LETTRE ===\nBonjour\n=== CV ===\n# Jeanne Martin\n- a", "prete")
        self.assertEqual(main.lire_profil()["nom"], "Jeanne Martin")
        d = self.demander()
        self.agent(d["jeton"], "=== LETTRE ===\nBonjour\n=== CV ===\n# Autre Nom\n- a", "prete")
        self.assertEqual(main.lire_profil()["nom"], "Jeanne Martin")

    def test_flux_agent(self):
        self.assertEqual(main.lire_lettre(self.id)["statut"], "aucune")
        self.assertEqual(main.prendre_demande_lettre(), {"demandee": False})
        self.assertEqual(main.demander_lettre(self.id)["statut"], "demandee")
        d = main.prendre_demande_lettre()
        self.assertEqual((d["offre_id"], d["nom"], d["lettre_modele"], d["cv_modele"]), (self.id, "Alain Dupont", "Bonjour [Entreprise]", "# Alain"))
        self.assertEqual(d["offre"]["entreprise"], "Société Générale")
        self.assertRegex(d["date"], r"^\d{1,2} \S+ \d{4}$")
        self.assertEqual(main.prendre_demande_lettre(), {"demandee": False})
        self.assertEqual(main.lire_lettre(self.id)["statut"], "en_cours")
        self.assertNotIn("jeton", main.lire_lettre(self.id))
        self.agent(d["jeton"], "blabla === LETTRE ===\nBonjour ent\n=== C")
        vue = main.lire_lettre(self.id)
        self.assertEqual((vue["lettre"], vue["cv"]), ("Bonjour ent", ""))
        self.agent(d["jeton"], "=== LETTRE ===\nBonjour entreprise\n\n=== CV ===\n# Alain\n- a")
        vue = main.lire_lettre(self.id)
        self.assertEqual((vue["lettre"], vue["cv"]), ("Bonjour entreprise", "# Alain\n- a"))
        self.agent(d["jeton"], "=== LETTRE ===\nFinal", "prete")
        vue = main.lire_lettre(self.id)
        self.assertEqual((vue["statut"], vue["lettre"], vue["cv"]), ("prete", "Final", ""))
        self.assertEqual(documents.decouper("sans marqueur"), ("sans marqueur", ""))

    def test_jeton_perime_et_reponse_vide(self):
        d = self.demander()
        main.demander_lettre(self.id)
        with self.assertRaises(HTTPException) as e:
            self.agent(d["jeton"], "x")
        self.assertEqual(e.exception.status_code, 409)
        nouveau = main.prendre_demande_lettre()
        self.agent(nouveau["jeton"], "=== LETTRE ===\n", "prete")
        vue = main.lire_lettre(self.id)
        self.assertEqual((vue["statut"], vue["erreur"]), ("erreur", "Réponse vide de Claude"))
        main.supprimer_offre(self.id)
        self.assertEqual(stockage.lire("lettres.json"), {})

    def test_agent_mort_repris(self):
        d = self.demander()
        main.stockage.modifier("lettres.json", lambda l: l[self.id].update(maj_le=(datetime.now(timezone.utc) - timedelta(minutes=10.5)).isoformat()))
        repris = main.prendre_demande_lettre()
        self.assertTrue(repris["demandee"])
        self.assertNotEqual(repris["jeton"], d["jeton"])

    def test_lettre_orpheline_passe_en_erreur(self):
        d = self.demander()
        self.agent(d["jeton"], "=== LETTRE ===\nDébut de lettre")
        ancienne = (datetime.now(timezone.utc) - timedelta(minutes=12)).isoformat()
        stockage.modifier("lettres.json", lambda l: l[self.id].update(maj_le=ancienne))
        self.assertEqual(main.lire_activite()["lettres"], [])
        vue = main.lire_lettre(self.id)
        self.assertEqual((vue["statut"], vue["erreur"], vue["lettre"]), ("erreur", "Rédaction interrompue : relance-la.", "Début de lettre"))
        self.assertEqual(stockage.lire("lettres.json")[self.id]["jeton"], "")
        self.assertEqual(main.demander_lettre(self.id)["statut"], "demandee")

    def test_lettre_orpheline_vue_par_l_agent_et_la_lecture(self):
        d = self.demander()
        stockage.modifier("lettres.json", lambda l: l[self.id].update(maj_le=(datetime.now(timezone.utc) - timedelta(minutes=12)).isoformat()))
        self.assertEqual(main.prendre_demande_lettre(), {"demandee": False})
        self.assertEqual(main.lire_lettre(self.id)["statut"], "erreur")
        self.assertNotEqual(d["jeton"], "")

    def test_lettre_recente_reste_en_cours(self):
        d = self.demander()
        self.agent(d["jeton"], "=== LETTRE ===\nDébut")
        stockage.modifier("lettres.json", lambda l: l[self.id].update(maj_le=(datetime.now(timezone.utc) - timedelta(minutes=5)).isoformat()))
        self.assertEqual(main.lire_lettre(self.id)["statut"], "en_cours")
        self.assertEqual([l["statut"] for l in main.lire_activite()["lettres"]], ["en_cours"])

    def test_edition_manuelle(self):
        main.demander_lettre(self.id)
        with self.assertRaises(HTTPException) as e:
            main.modifier_lettre(self.id, LettreEntree(lettre="a", cv="b"))
        self.assertEqual(e.exception.status_code, 409)
        self.lettre_prete()
        vue = main.modifier_lettre(self.id, LettreEntree(lettre="Ma lettre", cv="# Moi"))
        self.assertEqual((vue["statut"], vue["lettre"]), ("prete", "Ma lettre"))

    def test_pdf(self):
        with self.assertRaises(HTTPException) as e:
            main.lire_lettre_pdf(self.id)
        self.assertEqual(e.exception.status_code, 404)
        self.lettre_prete()
        lettre, cv = main.lire_lettre_pdf(self.id), main.lire_cv_pdf(self.id)
        self.assertTrue(lettre.body.startswith(b"%PDF") and cv.body.startswith(b"%PDF"))
        self.assertIn("Lettre de motivation - Soci", lettre.headers["content-disposition"])
        self.assertIn("filename*=UTF-8''CV%20-%20Alain%20Dupont", cv.headers["content-disposition"])
        texte = "é œ « » … – € ’ à ç"
        from io import BytesIO
        from pypdf import PdfReader
        extrait = PdfReader(BytesIO(documents.pdf_lettre(f"{texte}\n\nligne ✓"))).pages[0].extract_text()
        self.assertIn(texte, extrait)
        self.assertTrue(documents.pdf_cv("# Nom\n\n## Section\n- puce " + "long " * 80 + "\ntexte").startswith(b"%PDF"))

    def envoi(self, **extra):
        return main.envoyer_candidature(self.id, EnvoiEntree(a="rh@acme.fr", objet="Candidature", corps="Bonjour", cv=extra.get("cv", "adapte")))

    def test_envoi(self):
        self.lettre_prete()
        with self.assertRaises(HTTPException) as e:
            self.envoi()
        self.assertEqual(e.exception.status_code, 503)
        with mock.patch.dict(os.environ, ENV_SMTP), mock.patch("documents.smtplib.SMTP") as smtp:
            res = self.envoi()
            message = smtp.return_value.send_message.call_args.args[0]
            smtp.return_value.starttls.assert_called_once()
            smtp.return_value.login.assert_called_once_with("alain@exemple.fr", "secret")
            self.assertEqual(message["To"], "rh@acme.fr")
            self.assertEqual(len(list(message.iter_attachments())), 2)
            self.assertEqual(res["statut_offre"], "postulee")
            self.assertEqual(main.lire_lettre(self.id)["envoyee_a"], "rh@acme.fr")
            with self.assertRaises(HTTPException) as e:
                self.envoi(cv="origine")
            self.assertEqual(e.exception.status_code, 400)
        with mock.patch.dict(os.environ, {**ENV_SMTP, "SMTP_PORT": "465"}), mock.patch("documents.smtplib.SMTP_SSL") as ssl:
            self.envoi()
            ssl.assert_called_once()

    def test_envoi_echec_et_limite(self):
        self.lettre_prete()
        with mock.patch.dict(os.environ, ENV_SMTP), mock.patch("documents.smtplib.SMTP") as smtp:
            smtp.side_effect = OSError("connexion refusée")
            with self.assertRaises(HTTPException) as e:
                self.envoi()
            self.assertEqual((e.exception.status_code, e.exception.detail), (502, "Envoi impossible : connexion refusée"))
            self.assertIsNone(main.lire_lettre(self.id)["envoyee_le"])
            smtp.side_effect = None
            for _ in range(20):
                self.envoi()
            with self.assertRaises(HTTPException) as e:
                self.envoi()
            self.assertEqual(e.exception.status_code, 429)

    def test_limite_tenue_et_creneau_libere(self):
        self.lettre_prete()
        with mock.patch.dict(os.environ, ENV_SMTP), mock.patch("documents.smtplib.SMTP") as smtp:
            smtp.side_effect = OSError("non")
            with self.assertRaises(HTTPException):
                self.envoi()
            self.assertEqual(stockage.lire("profil.json")["envois"], [])
            smtp.side_effect = None
            fils = [threading.Thread(target=lambda: self.essayer()) for _ in range(30)]
            [f.start() for f in fils]
            [f.join() for f in fils]
            self.assertEqual(len(stockage.lire("profil.json")["envois"]), 20)

    def essayer(self):
        try:
            self.envoi()
        except HTTPException:
            pass

    def test_erreur_agent_garde_le_texte_partiel(self):
        d = self.demander()
        self.agent(d["jeton"], "=== LETTRE ===\nDebut")
        self.agent(d["jeton"], "", "erreur", "Boum")
        vue = main.lire_lettre(self.id)
        self.assertEqual((vue["statut"], vue["lettre"], vue["erreur"]), ("erreur", "Debut", "Boum"))

    def test_put_agent_tardif_refuse(self):
        d = self.demander()
        self.agent(d["jeton"], "=== LETTRE ===\nA", "prete")
        main.modifier_lettre(self.id, LettreEntree(lettre="Editee", cv=""))
        with self.assertRaises(HTTPException) as e:
            self.agent(d["jeton"], "=== LETTRE ===\nB", "prete")
        self.assertEqual(e.exception.status_code, 409)
        self.assertEqual(main.lire_lettre(self.id)["lettre"], "Editee")

    def test_annuler_en_cours(self):
        d = self.demander()
        self.agent(d["jeton"], "=== LETTRE ===\nDebut")
        vue = main.annuler_lettre(self.id)
        self.assertEqual((vue["statut"], vue["lettre"], vue["erreur"]), ("erreur", "Debut", "Annulée depuis l'app"))
        self.assertEqual(main.lire_lettre(self.id), vue)
        with self.assertRaises(HTTPException) as e:
            self.agent(d["jeton"], "=== LETTRE ===\nDebut suite")
        self.assertEqual(e.exception.status_code, 409)
        self.assertEqual(main.lire_lettre(self.id)["lettre"], "Debut")
        self.assertEqual(main.lire_activite()["lettres"], [])

    def test_annuler_demandee(self):
        main.demander_lettre(self.id)
        self.assertEqual(main.annuler_lettre(self.id)["statut"], "erreur")
        self.assertEqual(main.prendre_demande_lettre(), {"demandee": False})
        self.assertEqual(main.lire_activite()["lettres"], [])

    def test_annuler_sans_redaction(self):
        for preparer in (lambda: None, self.lettre_prete):
            preparer()
            with self.assertRaises(HTTPException) as e:
                main.annuler_lettre(self.id)
            self.assertEqual(e.exception.status_code, 409)

    def test_annuler_offre_inconnue(self):
        with self.assertRaises(HTTPException) as e:
            main.annuler_lettre("inconnue")
        self.assertEqual(e.exception.status_code, 404)

    def test_envoi_lettre_en_cours(self):
        main.demander_lettre(self.id)
        with self.assertRaises(HTTPException) as e:
            self.envoi()
        self.assertEqual(e.exception.status_code, 409)

    def test_envoi_entree_invalide(self):
        for extra in ({"a": "pas un mail"}, {"objet": "a\nBcc: x@y.fr"}, {"corps": ""}):
            with self.assertRaises(ValidationError):
                EnvoiEntree(**{"a": "rh@acme.fr", "objet": "o", "corps": "c", "cv": "adapte", **extra})


ANCIEN_CORPS = "Actuellement en formation, je souhaite mettre mes competences au service de votre equipe. " * 4
NOUVEAU_CORPS = "Je vous ecris pour candidater chez Zeta. Mon parcours en developpement web correspond a vos besoins. " * 4


POLICE_TTF = next(iter(glob.glob("/usr/share/fonts/**/DejaVuSans.ttf", recursive=True) + glob.glob("/usr/share/fonts/**/LiberationSans-Regular.ttf", recursive=True)), None)


def pdf_modele_canva(salutation="Madame, Monsieur,", avant=(), pied="", titre=""):
    pdf = FPDF(unit="mm", format="A4")
    pdf.set_margins(15, 0, 15)
    pdf.add_page()
    pdf.set_auto_page_break(False)
    pdf.set_fill_color(30, 90, 200)
    pdf.rect(150, 0, 60, 40, "F")
    pdf.ellipse(160, 12, 30, 30, "F")
    pdf.set_font("Helvetica", "B", 26)
    pdf.set_xy(15, 15)
    pdf.cell(0, 10, "LETTRE DE MOTIVATION")
    if titre:
        pdf.set_font("Helvetica", "", 12)
        pdf.set_xy(15, 5)
        pdf.cell(0, 5, titre)
        pdf.set_font("Helvetica", "B", 26)
    pdf.set_font("Helvetica", "B", 30)
    pdf.set_char_spacing(3)
    pdf.set_xy(15, 30)
    pdf.cell(0, 12, "ALAIN")
    pdf.set_xy(15, 42)
    pdf.cell(0, 12, "CORAZZINI")
    pdf.set_char_spacing(2)
    pdf.set_font("Helvetica", "B", 18)
    pdf.set_xy(15, 70)
    pdf.cell(0, 8, "ENTREPRISE")
    pdf.set_font("Helvetica", "", 9)
    pdf.set_xy(15, 78)
    pdf.cell(0, 6, "ADRESSE ENTREPRISE")
    pdf.line(15, 88, 195, 88)
    pdf.set_char_spacing(0.4)
    pdf.set_font("Helvetica", "", 10)
    for x, y, ligne_avant in avant:
        pdf.set_xy(x, y)
        pdf.cell(0, 5, ligne_avant)
    pdf.set_font("Helvetica", "B", 10)
    pdf.set_xy(15, 95)
    pdf.cell(0, 5, salutation)
    pdf.set_font("Helvetica", "", 10)
    pdf.set_xy(15, 105)
    for _ in range(3):
        pdf.multi_cell(0, 5, ANCIEN_CORPS, align="J", new_x="LMARGIN", new_y="NEXT")
        pdf.ln(5)
    pdf.multi_cell(0, 5, "Cordialement,", new_x="LMARGIN", new_y="NEXT")
    pdf.multi_cell(0, 5, "CORAZZINI Alain", new_x="LMARGIN", new_y="NEXT")
    if pied:
        pdf.set_font("Helvetica", "", 8)
        pdf.set_xy(15, 265)
        pdf.cell(0, 4, pied)
    pdf.rect(0, 275, 210, 22, "F")
    return bytes(pdf.output())


def pdf_modele_en_forme(modele):
    lecteur = PdfReader(BytesIO(modele))
    ecrivain = PdfWriter()
    ecrivain.add_page(lecteur.pages[0])
    page = ecrivain.pages[0]
    forme = DecodedStreamObject()
    forme.set_data(page.get_contents().get_data())
    forme.update({
        NameObject("/Type"): NameObject("/XObject"), NameObject("/Subtype"): NameObject("/Form"),
        NameObject("/BBox"): ArrayObject([NumberObject(0), NumberObject(0), NumberObject(600), NumberObject(850)]),
        NameObject("/Resources"): page["/Resources"],
    })
    appel = DecodedStreamObject()
    appel.set_data(b"q /Fm0 Do Q")
    page[NameObject("/Contents")] = ecrivain._add_object(appel)
    page[NameObject("/Resources")] = DictionaryObject({
        NameObject("/XObject"): DictionaryObject({NameObject("/Fm0"): ecrivain._add_object(forme)}),
    })
    sortie = BytesIO()
    ecrivain.write(sortie)
    return sortie.getvalue()


def texte_pdf(contenu):
    return PdfReader(BytesIO(contenu)).pages[0].extract_text()


def operateurs(contenu):
    page = PdfReader(BytesIO(contenu)).pages[0]
    return [op for _, op in ContentStream(page.get_contents(), None).operations]


def taille_et_pas(contenu):
    lecteur = PdfReader(BytesIO(contenu))
    page = lecteur.pages[0]
    segments = []
    documents.parcourir(ContentStream(page.get_contents(), lecteur, "bytes"), page["/Resources"].get_object(), documents.IDENTITE, lecteur, segments, {}, documents.nouveau_suivi())
    gabarit = documents.mesurer_gabarit(documents.regrouper_lignes(segments), float(page.mediabox.width))
    return gabarit["taille"], gabarit["interligne"]


def lettre_claude(corps=NOUVEAU_CORPS, paragraphes=3):
    return "Alain Corazzini\nENTREPRISE Zeta\nObjet : candidature\n\nMadame, Monsieur,\n\n" + "\n\n".join([corps] * paragraphes) + "\n\nCordialement,\nAlain Corazzini"


PHRASE = "Actuellement en troisième année de Bachelor"


def pdf_glyphes_un_par_un(phrase=PHRASE):
    pdf = FPDF(unit="mm", format="A4")
    pdf.core_fonts_encoding = "cp1252"
    pdf.add_page()
    pdf.set_font("Helvetica", "", 10)
    x = 15
    for c in phrase:
        pdf.set_xy(x, 20)
        pdf.cell(0, 5, c)
        x += pdf.get_string_width(c) + 1.2 + (2 if c == " " else 0)
    return bytes(pdf.output())


def pdf_tj_avec_decalages(phrase=PHRASE):
    pdf = FPDF(unit="mm", format="A4")
    pdf.core_fonts_encoding = "cp1252"
    pdf.add_page()
    pdf.set_font("Helvetica", "", 10)
    pdf.cell(0, 5, "x")
    elements = " ".join("(%s) %d" % (c, -900 if c == " " else -300) for c in phrase)
    pdf._out("BT /F1 10 Tf 40 780 Td [%s] TJ ET" % elements)
    return bytes(pdf.output())


def pdf_modele_glyphes():
    pdf = FPDF(unit="mm", format="A4")
    pdf.core_fonts_encoding = "cp1252"
    pdf.add_page()
    pdf.set_auto_page_break(False)

    def ecrire(y, texte, style, taille):
        pdf.set_font("Helvetica", style, taille)
        x = 15
        for c in texte:
            pdf.set_xy(x, y)
            pdf.cell(0, 5, c)
            x += pdf.get_string_width(c) + 1.0
    ecrire(70, "ENTREPRISE", "B", 18)
    ecrire(78, "ADRESSE ENTREPRISE", "", 9)
    ecrire(95, "Madame, Monsieur,", "B", 10)
    for y, ligne_texte in ((105, PHRASE), (110, "informatique je souhaite rejoindre votre equipe"), (115, "pour mettre mes competences a votre service")):
        ecrire(y, ligne_texte, "", 10)
    ecrire(130, "CORAZZINI Alain", "", 10)
    return bytes(pdf.output())


def lettre_courte():
    return "Madame, Monsieur,\n\nBonjour nouveau corps court.\n\nCordialement,\nAlain Corazzini"


class TestEspacement(Base):
    def test_reproductions_recollees(self):
        for modele in (pdf_glyphes_un_par_un(), pdf_tj_avec_decalages()):
            brut = texte_pdf(modele)
            self.assertNotIn(PHRASE, brut)
            self.assertIn(PHRASE, documents.normaliser_espacement(brut))

    def test_texte_normal_inchange(self):
        for texte in ("Je suis à Paris, a y 2024 A B", "Actuellement en troisième année de Bachelor", "A. Dupont\nNé le 1 2 2000", "Madame, Monsieur,"):
            self.assertEqual(documents.normaliser_espacement(texte), texte)
        self.assertEqual(texte_pdf(pdf_exemple("Mon parcours")), "Mon parcours")

    def test_televersement_normalise_lettre_et_cv(self):
        res = asyncio.run(main.envoyer_lettre_modele(FausseRequete(pdf_glyphes_un_par_un()), "l.pdf"))
        self.assertIn(PHRASE, res["lettre_modele"])
        res = asyncio.run(main.envoyer_cv(FausseRequete(pdf_tj_avec_decalages()), "cv.pdf"))
        self.assertIn(PHRASE, res["cv_modele"])

    def test_lettre_sur_modele_glyphes_un_par_un(self):
        modele = pdf_modele_glyphes()
        sortie = documents.pdf_sur_modele(lettre_courte(), modele, "Zeta", "Lyon")
        self.assertIsNotNone(sortie)
        texte = documents.normaliser_espacement(texte_pdf(sortie))
        self.assertIn("ZETA", texte.replace(" ", ""))
        self.assertIn("Bonjour nouveau corps court.", texte)
        self.assertNotIn("Actuellement", texte)
        self.assertNotIn("A c t u", texte_pdf(sortie))
        self.assertNotIn("ADRESSE", texte.replace(" ", ""))

    def test_fuite_detectee_avec_glyphes_un_par_un(self):
        with mock.patch.object(documents, "retirer_operations"):
            self.assertIsNone(documents.pdf_sur_modele(lettre_courte(), pdf_modele_glyphes(), "Zeta", "Lyon"))


def pdf_cv_canva(entreprise="Acme"):
    pdf = FPDF(unit="mm", format="A4")
    pdf.core_fonts_encoding = "cp1252"
    pdf.set_auto_page_break(False)
    pdf.set_margins(0, 0, 0)
    pdf.c_margin = 0
    def bande():
        pdf.set_fill_color(30, 90, 200)
        pdf.rect(0, 0, 65, 297, "F")
    def bloc(x, y, w, texte, taille=10, gras=False, couleur=(0, 0, 0), pas=5, align="L"):
        pdf.set_font("Helvetica", "B" if gras else "", taille)
        pdf.set_text_color(*couleur)
        pdf.set_xy(x, y)
        pdf.multi_cell(w, pas, texte, align=align)
    pdf.add_page()
    bande()
    blanc = (255, 255, 255)
    bloc(8, 20, 50, "CONTACT", 11, True, blanc, 6)
    bloc(8, 28, 50, "alain@exemple.fr", 9, False, blanc, 4.5)
    bloc(8, 34, 50, "06 12 34 56 78", 9, False, blanc, 4.5)
    bloc(8, 50, 50, "COMPETENCES", 11, True, blanc, 6)
    bloc(8, 58, 50, "Python, FastAPI, SQL, Docker, Linux et reseaux", 9, False, blanc, 4.5)
    bloc(75, 15, 120, "ALAIN CORAZZINI", 24, True, (20, 20, 20), 10)
    bloc(75, 30, 120, "Etudiant en troisieme annee de Bachelor informatique, je recherche un stage de six mois en developpement web pour mettre en pratique mes competences.", 11, False, (60, 60, 60), 5.5)
    bloc(75, 55, 120, "EXPERIENCES", 13, True, (30, 90, 200), 6)
    bloc(75, 65, 120, "Stagiaire developpeur - " + entreprise + " - 2024", 10, True, (0, 0, 0), 5)
    bloc(75, 72, 120, "Developpement d'une application interne avec Python et FastAPI, mise en place des tests et de l'integration continue pour toute l'equipe.", 10, False, (0, 0, 0), 5)
    bloc(75, 90, 120, "Projet - Work tracking - 2025", 10, True, (0, 0, 0), 5)
    bloc(75, 97, 120, "Application de suivi de stage avec un agent Claude qui adapte les lettres de motivation.", 10, False, (0, 0, 0), 5)
    pdf.set_fill_color(30, 90, 200)
    pdf.rect(0, 285, 210, 12, "F")
    pdf.add_page()
    bande()
    bloc(8, 20, 50, "LANGUES", 11, True, blanc, 6)
    bloc(8, 28, 50, "Francais, anglais", 9, False, blanc, 4.5)
    bloc(75, 15, 120, "FORMATION", 13, True, (30, 90, 200), 6)
    bloc(75, 25, 120, "2022 - 2025 Bachelor informatique, Ecole du Numerique", 10, True, (0, 0, 0), 5)
    bloc(75, 32, 120, "Specialisation developpement et cybersecurite, projets en equipe.", 10, False, (0, 0, 0), 5)
    return bytes(pdf.output())


def rectangles(contenu):
    total = 0
    for page in PdfReader(BytesIO(contenu)).pages:
        ops = [op for _, op in ContentStream(page.get_contents(), None).operations]
        total += sum(1 for i, op in enumerate(ops) if op == b"re" and (i + 1 >= len(ops) or ops[i + 1] != b"W"))
    return total


def texte_pages(contenu):
    return [p.extract_text() for p in PdfReader(BytesIO(contenu)).pages]


class TestCvSurModele(Base):
    def setUp(self):
        super().setUp()
        self.modele = pdf_cv_canva()
        self.blocs = documents.analyser_cv(self.modele)["blocs"]
        self.textes = [b["texte"] for b in self.blocs]

    def lignes(self, **remplacements):
        lignes = list(self.textes)
        for numero, texte in remplacements.items():
            lignes[int(numero[1:]) - 1] = texte
        return lignes

    def test_blocs_detectes_et_ids_stables(self):
        self.assertEqual([b["id"] for b in self.blocs], [f"B{n}" for n in range(1, len(self.blocs) + 1)])
        self.assertEqual(len(self.blocs), 16)
        self.assertEqual(self.textes[0], "CONTACT")
        self.assertEqual(self.textes[1], "alain@exemple.fr 06 12 34 56 78")
        self.assertEqual(self.textes[4], "ALAIN CORAZZINI")
        self.assertEqual(self.textes[7], "Stagiaire developpeur - Acme - 2024")
        self.assertEqual(self.textes, documents.textes_des_blocs(self.modele))
        self.assertEqual([b["page"] for b in self.blocs].count(1), 5)
        contact = self.blocs[0]
        self.assertEqual((contact["couleur"], contact["gras"], contact["taille"]), ((1.0, 1.0, 1.0), True, 11.0))
        self.assertFalse(self.blocs[8]["gras"])

    def test_bloc_modifie_design_conserve(self):
        nouveau = "Conception d'une API FastAPI pour Zeta, tests automatises et deploiement continu."
        sortie, effectives = documents.cv_sur_modele(self.modele, self.lignes(B9=nouveau, B2="alain@zeta.fr"))
        texte = texte_pages(sortie)[0]
        self.assertIn(nouveau.split(",")[0], texte)
        self.assertIn("alain@zeta.fr", texte)
        for ancien in ("Developpement d'une application", "alain@exemple.fr"):
            self.assertNotIn(ancien, texte)
        for intact in ("ALAIN CORAZZINI", "EXPERIENCES", "Stagiaire developpeur", "Projet - Work tracking", "CONTACT"):
            self.assertIn(intact, texte)
        self.assertEqual(len(texte_pages(sortie)), 2)
        apres = documents.analyser_cv(sortie)["blocs"]
        courriel = next(b for b in apres if "alain@zeta.fr" in b["texte"])
        self.assertEqual((courriel["couleur"], courriel["taille"], courriel["gras"]), ((1.0, 1.0, 1.0), 9.0, False))
        self.assertEqual(effectives[8], nouveau)
        self.assertEqual(effectives[0], "CONTACT")
        self.assertEqual(rectangles(sortie), rectangles(self.modele))
        self.assertGreater(rectangles(sortie), 0)

    def test_bloc_inchange_pdf_identique(self):
        sortie, effectives = documents.cv_sur_modele(self.modele, self.lignes())
        self.assertEqual(sortie, self.modele)
        self.assertEqual(effectives, self.textes)

    def test_bloc_trop_long_garde_l_original(self):
        trop_long = "Un texte volontairement beaucoup trop long pour la boite d'origine. " * 8
        sortie, effectives = documents.cv_sur_modele(self.modele, self.lignes(B11=trop_long, B9="Nouvelle ligne courte pour Zeta."))
        self.assertEqual(effectives[10], self.textes[10])
        self.assertEqual(effectives[8], "Nouvelle ligne courte pour Zeta.")
        texte = texte_pages(sortie)[0]
        self.assertIn(self.textes[10].split(" qui ")[0], texte)
        self.assertNotIn("volontairement", texte)

    def test_nombre_de_lignes_different_repli(self):
        self.assertIsNone(documents.cv_sur_modele(self.modele, self.lignes()[:-1]))
        markdown = "# Alain\n## Études\n- Master"
        sortie = documents.pdf_cv_adapte(markdown, self.modele)
        self.assertEqual(sortie[:5], b"%PDF-")
        self.assertIn("Alain", texte_pages(sortie)[0])
        self.assertNotIn("CONTACT", texte_pages(sortie)[0])

    def test_ids_inconnus_ou_doubles(self):
        originaux = ["a", "b", "c"]
        self.assertEqual(documents.cv_depuis_blocs(originaux, "B99: x", True), "a\nb\nc")
        self.assertEqual(documents.cv_depuis_blocs(originaux, "B99: x\nde la prose", True), "a\nb\nc")
        self.assertEqual(documents.cv_depuis_blocs(originaux, "B2: premier\nB2: dernier", True), "a\ndernier\nc")
        self.assertEqual(documents.cv_depuis_blocs(originaux, "# Markdown\n- puce", True), "# Markdown\n- puce")

    def test_titre_court_fuite_detectee(self):
        with mock.patch.object(documents, "retirer_operations"):
            self.assertIsNone(documents.cv_sur_modele(self.modele, self.lignes(B7="PARCOURS")))
        sortie, _ = documents.cv_sur_modele(self.modele, self.lignes(B7="PARCOURS"))
        self.assertIn("PARCOURS", texte_pages(sortie)[0])

    def test_echec_isole_a_un_bloc_garde_l_original(self):
        vraie = documents.taille_du_bloc

        def piege(pdf, bloc, texte, lignes_page):
            if bloc["texte"] == "Francais, anglais":
                raise ValueError("bloc impossible")
            return vraie(pdf, bloc, texte, lignes_page)

        lignes = list(self.textes)
        lignes[self.textes.index("Francais, anglais")] = "Francais, anglais, espagnol"
        lignes[self.textes.index("Specialisation developpement et cybersecurite, projets en equipe.")] = "Nouvelle ligne courte pour Zeta."
        with mock.patch.object(documents, "taille_du_bloc", piege):
            sortie, effectives = documents.cv_sur_modele(self.modele, lignes)
        self.assertEqual(effectives[self.textes.index("Francais, anglais")], "Francais, anglais")
        self.assertIn("Nouvelle ligne courte pour Zeta.", effectives)
        self.assertIn("Nouvelle ligne courte pour Zeta.", "".join(texte_pages(sortie)))
        self.assertNotIn("espagnol", "".join(texte_pages(sortie)))

    def test_cv_remplace_apres_la_demande_repli(self):
        identifiant = main.ajouter_offre(OffreManuelle(**offre(entreprise="Zeta")))["id"]
        asyncio.run(main.envoyer_cv(FausseRequete(self.modele), "cv.pdf"))
        main.demander_lettre(identifiant)
        demande = main.prendre_demande_lettre()
        autre = pdf_cv_canva(entreprise="Beta")
        self.assertNotEqual(autre, self.modele)
        brut = "=== LETTRE ===\nBonjour\n=== CV ===\nB6: Etudiant en Bachelor, je cherche un stage chez Zeta."
        asyncio.run(main.envoyer_cv(FausseRequete(autre), "cv.pdf"))
        main.enregistrer_lettre_agent(identifiant, AgentLettreEntree(jeton=demande["jeton"], brut=brut, statut="prete", erreur=""))
        cv = stockage.lire("lettres.json")[identifiant]["cv"].split("\n")
        self.assertEqual(len(cv), 16)
        pdf = main.lire_cv_pdf(identifiant).body
        self.assertEqual(texte_pages(pdf), texte_pages(documents.pdf_cv("\n".join(cv))))
        self.assertNotIn("Beta", texte_pages(pdf)[0])
        stockage.modifier("lettres.json", lambda l: l[identifiant].update(cv="\n".join(self.textes)))
        self.assertEqual(main.lire_cv_pdf(identifiant).body, autre)

    def test_fuite_detectee_repli(self):
        with mock.patch.object(documents, "retirer_operations"):
            self.assertIsNone(documents.cv_sur_modele(self.modele, self.lignes(B9="Nouvelle ligne courte pour Zeta.")))

    def test_sans_pdf_le_markdown_fonctionne(self):
        self.assertTrue(documents.pdf_cv_adapte("# Nom\n## Section\n- puce\ntexte").startswith(b"%PDF"))
        self.assertIsNone(documents.textes_des_blocs(pdf_exemple("un seul bloc")))

    def test_flux_complet_upload_demande_reception_apercu_envoi(self):
        identifiant = main.ajouter_offre(OffreManuelle(**offre(entreprise="Zeta")))["id"]
        res = asyncio.run(main.envoyer_cv(FausseRequete(self.modele), "cv.pdf"))
        self.assertEqual(res["cv_modele"].split("\n"), self.textes)
        main.demander_lettre(identifiant)
        demande = main.prendre_demande_lettre()
        lignes_demande = demande["cv_modele"].split("\n")
        self.assertEqual(lignes_demande[0], "B1: CONTACT")
        self.assertEqual(len(lignes_demande), 16)
        trop_long = "Un texte volontairement beaucoup trop long pour la boite d'origine. " * 8
        brut = "=== LETTRE ===\nBonjour\n=== CV ===\nB6: Etudiant en Bachelor, je cherche un stage chez Zeta.\nB11: " + trop_long
        main.enregistrer_lettre_agent(identifiant, AgentLettreEntree(jeton=demande["jeton"], brut=brut, statut="prete", erreur=""))
        cv = stockage.lire("lettres.json")[identifiant]["cv"].split("\n")
        self.assertEqual(len(cv), 16)
        self.assertEqual(cv[5], "Etudiant en Bachelor, je cherche un stage chez Zeta.")
        self.assertEqual(cv[10], self.textes[10])
        self.assertEqual(cv[0], "CONTACT")
        apercu = main.lire_cv_pdf(identifiant).body
        page = texte_pages(apercu)[0]
        self.assertIn("je cherche un stage chez Zeta.", page)
        self.assertNotIn("Etudiant en troisieme", page)
        self.assertIn("EXPERIENCES", page)
        with mock.patch.dict(os.environ, ENV_SMTP), mock.patch.object(documents, "envoyer_mail") as envoyer:
            main.envoyer_candidature(identifiant, EnvoiEntree(a="rh@zeta.fr", objet="Candidature", corps="Bonjour", cv="adapte"))
        self.assertEqual(texte_pages(envoyer.call_args.args[5][1][1]), texte_pages(apercu))

    def test_reception_en_flux_et_edition_manuelle(self):
        identifiant = main.ajouter_offre(OffreManuelle(**offre(entreprise="Zeta")))["id"]
        asyncio.run(main.envoyer_cv(FausseRequete(self.modele), "cv.pdf"))
        main.demander_lettre(identifiant)
        demande = main.prendre_demande_lettre()
        main.enregistrer_lettre_agent(identifiant, AgentLettreEntree(jeton=demande["jeton"], brut="=== LETTRE ===\nBon", statut="en_cours", erreur=""))
        self.assertEqual(main.lire_lettre(identifiant)["cv"], "")
        main.enregistrer_lettre_agent(identifiant, AgentLettreEntree(jeton=demande["jeton"], brut="=== LETTRE ===\nBonjour\n=== CV ===\nB3: COMPETENCES CLES", statut="en_cours", erreur=""))
        self.assertEqual(main.lire_lettre(identifiant)["cv"].split("\n")[2], "COMPETENCES CLES")
        main.enregistrer_lettre_agent(identifiant, AgentLettreEntree(jeton=demande["jeton"], brut="=== LETTRE ===\nBonjour\n=== CV ===\n", statut="prete", erreur=""))
        self.assertEqual(main.lire_lettre(identifiant)["cv"].split("\n"), self.textes)
        manuel = self.lignes(B6="Accroche modifiee a la main chez Zeta.")
        main.modifier_lettre(identifiant, LettreEntree(lettre="Bonjour", cv="\n".join(manuel)))
        self.assertIn("Accroche modifiee a la main", texte_pages(main.lire_cv_pdf(identifiant).body)[0])
        main.modifier_lettre(identifiant, LettreEntree(lettre="Bonjour", cv="# Markdown\n- puce"))
        self.assertNotIn("CONTACT", texte_pages(main.lire_cv_pdf(identifiant).body)[0])


def decaler_mediabox(contenu, bas=7.83):
    ecrivain = PdfWriter(clone_from=PdfReader(BytesIO(contenu)))
    for page in ecrivain.pages:
        haut = float(page.mediabox.top)
        boite = RectangleObject([0, bas, float(page.mediabox.right), haut + bas])
        page.mediabox = boite
        page.cropbox = boite
    sortie = BytesIO()
    ecrivain.write(sortie)
    return sortie.getvalue()


def pdf_cv_motifs():
    pdf = FPDF(unit="pt", format="A4")
    pdf.core_fonts_encoding = "cp1252"
    pdf.set_auto_page_break(False)
    pdf.set_margins(0, 0, 0)
    pdf.c_margin = 0
    pdf.add_page()

    def texte(x, y, largeur, contenu, taille=12, gras=False, pas=14, align="L", couleur=(0, 0, 0)):
        pdf.set_font("Helvetica", "B" if gras else "", taille)
        pdf.set_text_color(*couleur)
        pdf.set_xy(x, y)
        pdf.multi_cell(largeur, pas, contenu, align=align)

    for _ in range(3):
        texte(224 + _ * 0.1, 30, 300, "CV STAGE", 22, True, 26)
    texte(40, 100, 170, "PROFIL", 15, True, 18)
    texte(40, 130, 170, "Etudiant en deuxieme annee de Bachelor a Epitech Bordeaux, je suis actuellement en specialisation cloud et reseaux, a la recherche d'un stage de cinq mois.", 12, False, 14, "J")
    texte(224, 130, 300, "EXPERIENCES", 12, True, 14)
    for n, ligne_puce in enumerate(("Preparation de postes informatiques.", "Deploiement de solutions cloud.", "Support aux utilisateurs.")):
        y = 160 + n * 14
        pdf.set_fill_color(0, 0, 0)
        pdf.rect(224, y + 3, 5, 5, "F")
        texte(236, y, 300, ligne_puce, 10, False, 14)
    texte(40, 260, 170, "CONTACT", 15, True, 18)
    texte(40, 290, 170, "alain@exemple.fr", 10, False, 14)
    texte(40, 304, 170, "Bordeaux 33000", 10, False, 14)
    for n, cache in enumerate(("Scripts bash reseau", "Git GitHub Linux", "Cloud computing", "Securite reseau")):
        texte(60 + n * 3, 500 + n * 2, 300, cache, 12, False, 14, "L", (255, 255, 250))
    pdf.text_mode = "INVISIBLE"
    texte(224, 600, 300, "Mot cache invisible", 12, False, 14)
    pdf.text_mode = "FILL"
    return bytes(pdf.output())


class TestMotifsCanva(Base):
    def setUp(self):
        super().setUp()
        self.modele = pdf_cv_motifs()
        self.blocs = documents.analyser_cv(self.modele)["blocs"]
        self.textes = [b["texte"] for b in self.blocs]

    def test_deux_colonnes_proches_separees(self):
        profil = next(t for t in self.textes if t.startswith("Etudiant"))
        self.assertTrue(profil.endswith("cinq mois."))
        self.assertNotIn("EXPERIENCES", profil)
        self.assertIn("EXPERIENCES", self.textes)
        self.assertIn("PROFIL", self.textes)

    def test_glyphes_dedoubles_jamais_envoyes(self):
        self.assertFalse(any("STAGE" in t for t in self.textes))
        lignes = list(self.textes)
        lignes[self.textes.index("PROFIL")] = "RESUME"
        sortie, _ = documents.cv_sur_modele(self.modele, lignes)
        self.assertIn("CV STAGE", texte_pages(sortie)[0].replace("\n", " "))
        self.assertIn("RESUME", texte_pages(sortie)[0])

    def test_texte_invisible_jamais_envoye(self):
        for cache in ("Scripts", "Cloud computing", "invisible", "Git"):
            self.assertFalse(any(cache in t for t in self.textes), cache)
        lignes = list(self.textes)
        lignes[self.textes.index("PROFIL")] = "RESUME"
        sortie, _ = documents.cv_sur_modele(self.modele, lignes)
        brut = texte_pages(sortie)[0]
        for cache in ("Scripts bash", "Cloud computing", "invisible"):
            self.assertIn(cache, brut)

    def test_puces_voisines_un_bloc_chacune(self):
        for puce in ("Preparation de postes informatiques.", "Deploiement de solutions cloud.", "Support aux utilisateurs."):
            self.assertIn(puce, self.textes)
        lignes = list(self.textes)
        lignes[self.textes.index("Deploiement de solutions cloud.")] = "Deploiement de solutions cloud et reseau."
        sortie, effectives = documents.cv_sur_modele(self.modele, lignes)
        brut = texte_pages(sortie)[0]
        self.assertIn("Deploiement de solutions cloud et reseau.", brut)
        self.assertIn("Preparation de postes informatiques.", brut)
        self.assertIn("Support aux utilisateurs.", brut)
        self.assertEqual(rectangles(sortie), rectangles(self.modele))

    def test_mediabox_decalee_cv(self):
        decale = decaler_mediabox(self.modele)
        blocs = documents.analyser_cv(decale)["blocs"]
        self.assertEqual([b["texte"] for b in blocs], self.textes)
        lignes = list(self.textes)
        lignes[self.textes.index("Support aux utilisateurs.")] = "Support aux utilisateurs et reseaux."
        sortie, _ = documents.cv_sur_modele(decale, lignes)
        brut = texte_pages(sortie)[0]
        self.assertIn("Support aux utilisateurs et reseaux.", brut)
        self.assertNotIn("Support aux utilisateurs.", brut)
        apres = {b["texte"]: b for b in documents.analyser_cv(sortie)["blocs"]}
        avant = {b["texte"]: b for b in documents.analyser_cv(decale)["blocs"]}
        self.assertAlmostEqual(apres["Support aux utilisateurs et reseaux."]["y"], avant["Support aux utilisateurs."]["y"], delta=0.6)
        self.assertAlmostEqual(apres["Support aux utilisateurs et reseaux."]["x"], avant["Support aux utilisateurs."]["x"], delta=0.6)

    def test_mediabox_decalee_lettre(self):
        modele = pdf_modele_canva()
        decale = decaler_mediabox(modele)
        sortie = documents.pdf_sur_modele(lettre_claude(), decale, "Zeta", "Lyon")
        self.assertIsNotNone(sortie)
        texte = texte_pdf(sortie)
        self.assertIn(NOUVEAU_CORPS[:40], texte)
        self.assertNotIn("Actuellement", texte)
        reference = documents.pdf_sur_modele(lettre_claude(), modele, "Zeta", "Lyon")

        def premiere_ligne(contenu):
            lecteur = PdfReader(BytesIO(contenu))
            page = lecteur.pages[0]
            segments = []
            documents.parcourir(ContentStream(page.get_contents(), lecteur, "bytes"), page["/Resources"].get_object(), documents.IDENTITE, lecteur, segments, {}, documents.nouveau_suivi())
            return max((s for s in segments if s["texte"].startswith("Je vous ecris")), key=lambda s: s["y"])

        a, b = premiere_ligne(sortie), premiere_ligne(reference)
        self.assertAlmostEqual(a["x"], b["x"], delta=0.6)
        self.assertAlmostEqual(a["y"], b["y"], delta=0.6)

    def test_creneau_tj_sans_faux_espaces_ni_manquants(self):
        pdf = FPDF(unit="pt", format="A4")
        pdf.core_fonts_encoding = "cp1252"
        pdf.add_page()
        pdf.set_font("Helvetica", "", 10)
        pdf.cell(0, 10, "x")
        pdf._out("BT /F1 10 Tf 40 700 Td [(prenom.nom@g) 25 (m) -20 (ail) 30 (.com)] TJ ET")
        pdf._out("BT /F1 10 Tf 40 680 Td [(Bachelor) -300 (professionnel)] TJ ET")
        pdf._out("BT /F1 10 Tf 40 660 Td [(AB) -500 (CD)] TJ ET")
        lecteur = PdfReader(BytesIO(bytes(pdf.output())))
        page = lecteur.pages[0]
        segments = []
        documents.parcourir(ContentStream(page.get_contents(), lecteur, "bytes"), page["/Resources"].get_object(), documents.IDENTITE, lecteur, segments, {}, documents.nouveau_suivi())
        textes = [s["texte"] for s in segments]
        self.assertIn("prenom.nom@gmail.com", textes)
        self.assertIn("Bachelor professionnel", textes)
        ab = next(s for s in segments if s["texte"].startswith("AB"))
        self.assertAlmostEqual(ab["droite"] - ab["x"], (667 + 722 + 500 + 722 + 722) / 1000 * 10, delta=1.0)

    def test_compatible_nfkc_et_equivalents(self):
        self.assertEqual(documents.compatible("2ᵉ année"), "2e année")
        self.assertEqual(documents.compatible("a → b ✓ …"), "a -> b v …")
        self.assertEqual(documents.compatible("œ « » – € ’"), "œ « » – € ’")
        self.assertNotIn("?", documents.compatible("Ⅳ ½ ﬁ ǅ"))
        self.assertIn("2e", texte_pdf(documents.pdf_lettre("Madame, Monsieur,\n\nEn 2ᵉ année")))

    def test_sous_titre_markdown(self):
        sortie = documents.pdf_cv("# Alain\n## Competences\n### Reseaux et securite\n- VLAN\ntexte")
        texte = texte_pdf(sortie)
        self.assertIn("Reseaux et securite", texte)
        self.assertNotIn("###", texte)
        self.assertIn("2e", texte_pdf(documents.pdf_cv("# Alain\ntexte 2ᵉ")))


class TestLettreSurModele(Base):
    def test_texte_remplace_et_design_conserve(self):
        modele = pdf_modele_canva()
        sortie = documents.pdf_lettre(lettre_claude(), modele, "Zeta Industries", "Lyon")
        self.assertTrue(sortie.startswith(b"%PDF"))
        texte = texte_pdf(sortie)
        for present in ("Madame, Monsieur,", NOUVEAU_CORPS[:40], "ZETA INDUSTRIES", "LYON", "LETTRE DE MOTIVATION", "ALAIN", "CORAZZINI", "Cordialement,"):
            self.assertIn(present, texte)
        for absent in ("Actuellement", "ADRESSE", "ENTREPRISE", "Objet", "CORAZZINI Alain"):
            self.assertNotIn(absent, texte)
        self.assertEqual(texte.count("Madame, Monsieur,"), 1)
        for forme in (b"re", b"c", b"f", b"l"):
            self.assertGreaterEqual(operateurs(sortie).count(forme), operateurs(modele).count(forme), forme)

    def test_objet_et_date_avant_salutation_repli_simple(self):
        modele = pdf_modele_canva(avant=[(15, 90, "Objet : candidature stage"), (150, 85, "Lyon, le 12 mars")])
        self.assertIsNone(documents.pdf_sur_modele(lettre_claude(), modele, "Zeta", "Lyon"))
        sortie = documents.pdf_lettre(lettre_claude(), modele, "Zeta", "Lyon")
        self.assertNotIn("LETTRE DE MOTIVATION", texte_pdf(sortie))

    def test_segment_non_retire_repli_simple(self):
        modele = pdf_modele_canva()
        with mock.patch.object(documents, "retirer_operations"):
            self.assertIsNone(documents.pdf_sur_modele(lettre_claude(), modele, "Zeta", "Lyon"))
        self.assertIsNotNone(documents.pdf_sur_modele(lettre_claude(), modele, "Zeta", "Lyon"))

    def test_pied_de_page_et_titre_conserves(self):
        modele = pdf_modele_canva(pied="www.exemple.fr contact@exemple.fr", titre="Stage en entreprise")
        sortie = documents.pdf_sur_modele(lettre_claude(), modele, "Zeta", "Lyon")
        self.assertIsNotNone(sortie)
        texte = texte_pdf(sortie)
        self.assertIn("www.exemple.fr contact@exemple.fr", texte)
        self.assertIn("Stage en entreprise", texte)
        self.assertIn("ZETA", texte)
        self.assertNotIn("Actuellement", texte)

    def test_xobject_cyclique_repli_simple(self):
        ecrivain = PdfWriter()
        page = ecrivain.add_blank_page(595, 842)
        forme = DecodedStreamObject()
        forme.set_data(b"/Fm0 Do")
        reference = ecrivain._add_object(forme)
        ressources = DictionaryObject({NameObject("/XObject"): DictionaryObject({NameObject("/Fm0"): reference})})
        forme.update({
            NameObject("/Type"): NameObject("/XObject"), NameObject("/Subtype"): NameObject("/Form"),
            NameObject("/BBox"): ArrayObject([NumberObject(0), NumberObject(0), NumberObject(600), NumberObject(850)]),
            NameObject("/Resources"): ressources,
        })
        appel = DecodedStreamObject()
        appel.set_data(b"/Fm0 Do")
        page[NameObject("/Contents")] = ecrivain._add_object(appel)
        page[NameObject("/Resources")] = ressources
        sortie = BytesIO()
        ecrivain.write(sortie)
        with self.assertRaises(documents.PdfHostile):
            documents.pdf_sur_modele(lettre_claude(), sortie.getvalue(), "Zeta", "Lyon")
        simple = documents.pdf_lettre(lettre_claude(), sortie.getvalue(), "Zeta", "Lyon")
        self.assertIn("Madame, Monsieur,", texte_pdf(simple))

    def test_budget_d_operations(self):
        ecrivain = PdfWriter()
        page = ecrivain.add_blank_page(595, 842)
        contenu = DecodedStreamObject()
        contenu.set_data(b"q Q " * (documents.BUDGET_OPERATIONS // 2 + 10))
        page[NameObject("/Contents")] = ecrivain._add_object(contenu)
        sortie = BytesIO()
        ecrivain.write(sortie)
        with self.assertRaises(documents.PdfHostile):
            documents.pdf_sur_modele(lettre_claude(), sortie.getvalue(), "Zeta", "Lyon")
        self.assertTrue(documents.pdf_lettre(lettre_claude(), sortie.getvalue(), "Zeta", "Lyon").startswith(b"%PDF"))

    @unittest.skipUnless(POLICE_TTF, "aucune police TTF trouvée")
    def test_police_truetype_identity_h(self):
        pdf = FPDF(unit="mm", format="A4")
        pdf.set_margins(15, 0, 15)
        pdf.add_page()
        pdf.set_auto_page_break(False)
        pdf.add_font("Test", "", POLICE_TTF)
        pdf.set_font("Test", "", 10)
        pdf.set_char_spacing(0.3)
        pdf.set_xy(15, 20)
        pdf.cell(0, 5, "ENTREPRISE")
        pdf.set_xy(15, 60)
        pdf.cell(0, 5, "Madame, Monsieur,")
        pdf.set_xy(15, 70)
        pdf.multi_cell(0, 5, "Ancien corps de lettre très long é à ç " * 10, align="J")
        modele = bytes(pdf.output())
        self.assertIn("Ancien corps", texte_pdf(modele))
        sortie = documents.pdf_sur_modele("Madame, Monsieur,\n\nNouveau corps é à", modele, "Zeta", "Lyon")
        self.assertIsNotNone(sortie)
        texte = texte_pdf(sortie)
        self.assertIn("Nouveau corps é à", texte)
        self.assertIn("ZETA", texte)
        self.assertNotIn("Ancien", texte)

    def test_en_tete_de_claude_avant_la_salutation_ignore(self):
        texte = texte_pdf(documents.pdf_lettre(lettre_claude(), pdf_modele_canva(), "Zeta", ""))
        self.assertNotIn("ENTREPRISE Zeta", texte)
        self.assertEqual(texte.count("ALAIN"), 1)

    def test_lieu_inconnu_laisse_vide(self):
        texte = texte_pdf(documents.pdf_lettre(lettre_claude(), pdf_modele_canva(), "Zeta", ""))
        self.assertIn("ZETA", texte)
        self.assertNotIn("ADRESSE", texte)

    def test_nom_trop_long_reduit(self):
        sortie = documents.pdf_sur_modele(lettre_claude(), pdf_modele_canva(), "Une entreprise au nom vraiment tres tres long " * 2, "")
        self.assertIsNotNone(sortie)
        self.assertIn("UNE ENTREPRISE", texte_pdf(sortie))

    def test_texte_un_peu_long_reduit_la_taille(self):
        modele = pdf_modele_canva()
        self.assertEqual(taille_et_pas(modele)[0], 10.0)
        moyen = documents.pdf_sur_modele(lettre_claude((NOUVEAU_CORPS * 2)[:600]), modele, "Zeta", "")
        self.assertIsNotNone(moyen)
        taille, pas = taille_et_pas(moyen)
        self.assertTrue(7.5 <= taille < 10.0)
        self.assertLess(pas, taille_et_pas(modele)[1])

    def test_texte_trop_long_repli_simple(self):
        modele = pdf_modele_canva()
        trop_long = lettre_claude(paragraphes=12)
        self.assertIsNone(documents.pdf_sur_modele(trop_long, modele, "Zeta", "Lyon"))
        texte = texte_pdf(documents.pdf_lettre(trop_long, modele, "Zeta", "Lyon"))
        self.assertNotIn("LETTRE DE MOTIVATION", texte)
        self.assertIn("Madame, Monsieur,", texte)

    def test_modele_sans_salutation_repli_simple(self):
        modele = pdf_modele_canva(salutation="Texte libre")
        self.assertIsNone(documents.pdf_sur_modele(lettre_claude(), modele, "Zeta", "Lyon"))
        sortie = documents.pdf_lettre(lettre_claude(), modele, "Zeta", "Lyon")
        self.assertTrue(sortie.startswith(b"%PDF"))
        self.assertNotIn("LETTRE DE MOTIVATION", texte_pdf(sortie))

    def test_lettre_sans_salutation_repli_simple(self):
        modele = pdf_modele_canva()
        self.assertIsNone(documents.pdf_sur_modele("Un texte sans formule", modele, "Zeta", "Lyon"))
        self.assertIn("Un texte sans formule", texte_pdf(documents.pdf_lettre("Un texte sans formule", modele, "Zeta", "Lyon")))

    def test_modele_illisible_repli_simple(self):
        sortie = documents.pdf_lettre(lettre_claude(), b"%PDF-pas un vrai pdf", "Zeta", "Lyon")
        self.assertTrue(sortie.startswith(b"%PDF"))
        self.assertIn("Madame, Monsieur,", texte_pdf(sortie))

    def test_texte_dans_un_xobject(self):
        modele = pdf_modele_en_forme(pdf_modele_canva())
        self.assertIn("Actuellement", texte_pdf(modele))
        sortie = documents.pdf_sur_modele(lettre_claude(), modele, "Zeta", "Lyon")
        self.assertIsNotNone(sortie)
        texte = texte_pdf(sortie)
        self.assertNotIn("Actuellement", texte)
        self.assertIn(NOUVEAU_CORPS[:40], texte)
        self.assertIn("LETTRE DE MOTIVATION", texte)

    def test_apercu_et_envoi_utilisent_le_modele(self):
        main.modifier_profil(ProfilEntree(nom="Alain", lettre_modele="Madame", cv_modele="# Alain"))
        asyncio.run(main.envoyer_lettre_modele(FausseRequete(pdf_modele_canva()), "ma lettre.pdf"))
        identifiant = main.ajouter_offre(OffreManuelle(**offre(entreprise="Zeta", lieu="Lyon")))["id"]
        main.modifier_lettre(identifiant, LettreEntree(lettre=lettre_claude(), cv="# Alain"))
        apercu = main.lire_lettre_pdf(identifiant).body
        texte = texte_pdf(apercu)
        self.assertIn("LETTRE DE MOTIVATION", texte)
        self.assertIn("ZETA", texte)
        self.assertIn("LYON", texte)
        self.assertEqual(main.pdf_lettre_offre(identifiant)[0][:5], b"%PDF-")
        with mock.patch.dict(os.environ, ENV_SMTP), mock.patch.object(documents, "envoyer_mail") as envoyer:
            main.envoyer_candidature(identifiant, EnvoiEntree(a="rh@zeta.fr", objet="Candidature", corps="Bonjour", cv="adapte"))
        pieces = envoyer.call_args.args[5]
        self.assertIn("LETTRE DE MOTIVATION", texte_pdf(pieces[0][1]))


def pdf_lettre_entete(paragraphes=3, par_paragraphe=2, fin=True):
    pdf = FPDF(unit="mm", format="A4")
    pdf.core_fonts_encoding = "cp1252"
    pdf.set_margins(20, 0, 20)
    pdf.set_auto_page_break(False)
    pdf.c_margin = 0
    pdf.add_page()
    pdf.set_fill_color(30, 90, 200)
    pdf.rect(0, 0, 210, 38, "F")
    pdf.set_text_color(255, 255, 255)
    pdf.set_font("Helvetica", "B", 22)
    pdf.set_xy(20, 10)
    pdf.cell(0, 9, "Alain Corazzini")
    pdf.set_font("Helvetica", "", 9)
    pdf.set_xy(20, 24)
    pdf.cell(0, 5, "alain@exemple.fr | 06 12 34 56 78")
    pdf.set_text_color(0, 0, 0)
    pdf.set_font("Helvetica", "", 10)
    for n, ligne_dest in enumerate(("Hélio Data", "Service recrutement", "Toulouse")):
        pdf.set_xy(130, 50 + 5.8 * n)
        pdf.cell(0, 5, ligne_dest)
    pdf.set_xy(20, 72)
    pdf.cell(170, 5, "12 mars 2025", align="R")
    pdf.set_font("Helvetica", "B", 10)
    pdf.set_xy(20, 92)
    pdf.cell(0, 5, "Objet : candidature à l'alternance Analyste SOC")
    pdf.set_xy(20, 106)
    pdf.cell(0, 5, "Madame, Monsieur,")
    pdf.set_font("Helvetica", "", 10)
    y = 106 + 2 * 5.8
    for _ in range(paragraphes):
        for k in range(par_paragraphe):
            pdf.set_xy(20, y)
            pdf.cell(0, 5, "Mon parcours en cybersécurité correspond à votre besoin %d." % k)
            y += 5.8
        y += 5.8
    if fin:
        for texte in ("Je serais heureuse de vous rencontrer.", "Je vous prie d'agréer mes salutations."):
            pdf.set_xy(20, y)
            pdf.cell(0, 5, texte)
            y += 5.8 * 2
        pdf.set_xy(20, y)
        pdf.cell(0, 5, "Alain Corazzini")
    return bytes(pdf.output())


ENTETE_CLAUDE = (
    "Alain Corazzini\nalain@exemple.fr | 06 12 34 56 78\n\nNordlys Sécurité\nService recrutement\nBordeaux\n\n"
    "14 décembre 2026\n\nObjet : candidature à l'alternance Technicien réseau\n\n"
)
CORPS_CLAUDE = "Madame, Monsieur,\n\n" + "\n\n".join(["Je souhaite rejoindre Nordlys pour apprendre le métier de technicien réseau."] * 3) + "\n\nCordialement,\nAlain Corazzini"


def lignes_de_pdf(contenu):
    lecteur = PdfReader(BytesIO(contenu))
    page = lecteur.pages[0]
    segments = []
    documents.parcourir(ContentStream(page.get_contents(), lecteur, "bytes"), page["/Resources"].get_object(), documents.IDENTITE, lecteur, segments, {}, documents.nouveau_suivi())
    return documents.regrouper_lignes(segments), float(page.mediabox.width)


class TestEnteteDeLettre(Base):
    def test_objet_destinataire_et_date_reecrits_sans_fuite(self):
        modele = pdf_lettre_entete()
        sortie = documents.pdf_sur_modele(ENTETE_CLAUDE + CORPS_CLAUDE, modele, "", "")
        self.assertIsNotNone(sortie)
        texte = texte_pdf(sortie)
        for present in ("Alain Corazzini", "alain@exemple.fr", "Nordlys Sécurité", "Service recrutement", "Bordeaux", "14 décembre 2026", "Technicien réseau", "Je souhaite rejoindre Nordlys"):
            self.assertIn(present, texte)
        for absent in ("Hélio", "Toulouse", "12 mars", "Analyste", "Mon parcours"):
            self.assertNotIn(absent, texte)
        self.assertGreaterEqual(operateurs(sortie).count(b"re"), operateurs(modele).count(b"re"))
        avant, largeur = lignes_de_pdf(modele)
        apres, _ = lignes_de_pdf(sortie)
        date_avant = next(l for l in avant if "12 mars" in l["texte"])
        date_apres = next(l for l in apres if "14 décembre" in l["texte"])
        self.assertAlmostEqual(date_apres["droite"], date_avant["droite"], delta=1)
        self.assertAlmostEqual(date_apres["y"], date_avant["y"], delta=1)
        objet = next(l for l in apres if l["texte"].startswith("Objet"))
        self.assertTrue(objet["gras"])
        self.assertAlmostEqual(objet["x"], next(l for l in avant if l["texte"].startswith("Objet"))["x"], delta=1)
        nom = next(l for l in apres if l["texte"].startswith("Nordlys"))
        self.assertAlmostEqual(nom["x"], 130 * 72 / 25.4, delta=1)

    def test_lignes_identiques_non_touchees(self):
        modele = pdf_lettre_entete()
        sortie = documents.pdf_sur_modele(ENTETE_CLAUDE + CORPS_CLAUDE, modele, "", "")
        apres, _ = lignes_de_pdf(sortie)
        banniere = next(l for l in apres if l["texte"].startswith("Alain Corazzini") and l["y"] > 700)
        self.assertEqual(banniere["couleur"], (1.0, 1.0, 1.0))
        self.assertTrue(banniere["gras"])

    def test_structure_differente_repli(self):
        modele = pdf_lettre_entete()
        sans_ligne = ENTETE_CLAUDE.replace("Service recrutement\n", "") + CORPS_CLAUDE
        self.assertIsNone(documents.pdf_sur_modele(sans_ligne, modele, "", ""))
        self.assertIsNone(documents.pdf_sur_modele(CORPS_CLAUDE, modele, "", ""))
        sortie = documents.pdf_lettre(sans_ligne, modele, "", "")
        self.assertNotIn("Hélio", texte_pdf(sortie))

    def test_ligne_ajoutee_repli(self):
        modele = pdf_lettre_entete()
        ajoutee = ENTETE_CLAUDE.replace("Bordeaux\n", "Bordeaux\nFrance\n") + CORPS_CLAUDE
        self.assertIsNone(documents.pdf_sur_modele(ajoutee, modele, "", ""))

    def test_ancre_insuffisante_ou_paire_sans_rapport_repli(self):
        modele = pdf_lettre_entete()
        peu_d_ancres = ENTETE_CLAUDE.replace("alain@exemple.fr | 06 12 34 56 78", "Tel").replace("Alain Corazzini\n", "Nom\n", 1) + CORPS_CLAUDE
        self.assertIsNone(documents.pdf_sur_modele(peu_d_ancres, modele, "", ""))
        sans_rapport = ENTETE_CLAUDE.replace("Bordeaux", "Une ville tres lointaine et sans aucun rapport ici") + CORPS_CLAUDE
        self.assertIsNone(documents.pdf_sur_modele(sans_rapport, modele, "", ""))
        self.assertTrue(documents.sans_rapport("toulouse", "une ville tres lointaine"))
        self.assertFalse(documents.sans_rapport("toulouse", "bordeaux"))

    def test_ligne_sans_mot_n_est_pas_une_ancre(self):
        lignes = [{"texte": t} for t in ("—", "|", "Hélio Data", "Madame, Monsieur,")]
        self.assertIsNone(documents.remplacements_entete("—\n|\nNordlys\n\nMadame, Monsieur,", lignes))
        self.assertEqual(documents.occurrences(" a b a b ", " a b "), 2)

    def test_entete_inchange_sans_remplacement(self):
        modele = pdf_lettre_entete()
        entete = "Alain Corazzini\nalain@exemple.fr | 06 12 34 56 78\n\nHélio Data\nService recrutement\nToulouse\n\n12 mars 2025\n\nObjet : candidature à l'alternance Analyste SOC\n\n"
        sortie = documents.pdf_sur_modele(entete + CORPS_CLAUDE, modele, "", "")
        self.assertIsNotNone(sortie)
        self.assertIn("Hélio Data", texte_pdf(sortie))

    def test_entreprise_et_adresse_toujours_geres(self):
        modele = pdf_modele_canva()
        sortie = documents.pdf_lettre(lettre_claude(), modele, "Zeta Industries", "Lyon")
        self.assertIn("ZETA INDUSTRIES", texte_pdf(sortie))


class TestInterligne(Base):
    def test_ecarts_de_paragraphes_plus_nombreux(self):
        ecarts = [33.0, 16.4, 33.0, 16.4, 33.0, 16.4, 33.0, 33.0, 33.0]
        self.assertEqual(documents.mesurer_interligne(ecarts, 12), 16.4)
        self.assertEqual(documents.mesurer_paragraphe(ecarts, 16.4), 33.0)

    def test_un_seul_paragraphe_de_plusieurs_lignes(self):
        self.assertEqual(documents.mesurer_interligne([33.0] + [16.4] * 5 + [33.0, 33.0], 12), 16.4)

    def test_paragraphes_d_une_ligne_comportement_conserve(self):
        self.assertEqual(documents.mesurer_interligne([33.0] * 6, 12), 33.0)
        self.assertEqual(documents.mesurer_interligne([], 12), 12)

    def test_lettre_a_paragraphes_de_deux_lignes(self):
        modele = pdf_lettre_entete()
        lignes, largeur = lignes_de_pdf(modele)
        gabarit = documents.mesurer_gabarit(lignes, largeur, True)
        self.assertAlmostEqual(gabarit["interligne"], 5.8 * 72 / 25.4, delta=0.2)
        self.assertAlmostEqual(gabarit["paragraphe"], 2 * 5.8 * 72 / 25.4, delta=0.3)
        sortie = documents.pdf_sur_modele(ENTETE_CLAUDE + CORPS_CLAUDE, modele, "", "")
        self.assertIsNotNone(sortie)
        self.assertNotIn("Mon parcours", texte_pdf(sortie))

    def test_un_paragraphe_de_trois_lignes(self):
        modele = pdf_lettre_entete(paragraphes=1, par_paragraphe=3, fin=False)
        lignes, largeur = lignes_de_pdf(modele)
        gabarit = documents.mesurer_gabarit(lignes, largeur, True)
        self.assertAlmostEqual(gabarit["interligne"], 5.8 * 72 / 25.4, delta=0.2)


def pdf_cv_puces():
    pdf = FPDF(unit="mm", format="A4")
    pdf.core_fonts_encoding = "cp1252"
    pdf.set_auto_page_break(False)
    pdf.set_margins(0, 0, 0)
    pdf.c_margin = 0
    pdf.add_page()
    pdf.set_font("Helvetica", "B", 13)
    pdf.set_xy(75, 55)
    pdf.cell(120, 6, "EXPERIENCES")
    pdf.set_font("Helvetica", "", 10)
    for y, texte in (
        (65, "- Installation et configuration de commutateurs"),
        (70.5, "- Mise en place d'une supervision des postes"),
        (76, "et des serveurs du site"),
        (81.5, "- Redaction de procedures pour le support"),
    ):
        pdf.set_xy(75, y)
        pdf.cell(120, 5.5, texte)
    return bytes(pdf.output())


class TestPucesCv(Base):
    def setUp(self):
        super().setUp()
        self.modele = pdf_cv_puces()
        self.textes = documents.textes_des_blocs(self.modele)

    def test_une_puce_un_bloc_et_continuation_rattachee(self):
        self.assertEqual(self.textes, [
            "EXPERIENCES",
            "- Installation et configuration de commutateurs",
            "- Mise en place d'une supervision des postes et des serveurs du site",
            "- Redaction de procedures pour le support",
        ])

    def test_puce_modifiee_reste_sur_sa_ligne(self):
        lignes = list(self.textes)
        lignes[1] = "- Installation de commutateurs Cisco"
        sortie, effectives = documents.cv_sur_modele(self.modele, lignes)
        ecrit = texte_pdf(sortie).split("\n")
        self.assertIn("- Installation de commutateurs Cisco", ecrit)
        self.assertIn("- Redaction de procedures pour le support", ecrit)
        self.assertNotIn("Installation et configuration", " ".join(ecrit))
        self.assertEqual(effectives[1], lignes[1])

    def test_puce_sans_espace_ne_coupe_pas(self):
        self.assertTrue(documents.PUCE.match("• Réseau"))
        self.assertFalse(documents.PUCE.match("-Réseau"))
        self.assertFalse(documents.PUCE.match("Réseau - SOC"))

    def test_ancien_decoupage_jamais_applique(self):
        ancien = {"cv_hash": hashlib.sha256(self.modele).hexdigest()}
        self.assertTrue(main.modele_cv_perime(self.modele, ancien))
        courant = {"cv_hash": documents.empreinte_cv(self.modele)}
        self.assertFalse(main.modele_cv_perime(self.modele, courant))
        with mock.patch.object(documents, "DECOUPAGE_CV", documents.DECOUPAGE_CV + 1):
            self.assertTrue(main.modele_cv_perime(self.modele, courant))


class TestActivite(Base):
    def setUp(self):
        super().setUp()
        main.DERNIER_APPEL.update(veille=None, lettre=None)
        main.modifier_profil(ProfilEntree(nom="Alain", lettre_modele="Bonjour", cv_modele="# Alain"))

    def il_y_a(self, minutes):
        return (datetime.now(timezone.utc) - timedelta(minutes=minutes)).isoformat()

    def recherche(self, **champs):
        stockage.modifier("recherche.json", lambda r: r.update(champs))

    def test_repos_par_defaut(self):
        self.assertEqual(
            main.lire_activite(),
            {
                "recherche": {"etat": "repos", "depuis": None},
                "lettres": [],
                "agents": {"veille": None, "lettre": None},
                "boite": {"active": False, "derniere_verif": None, "erreur": ""},
            },
        )

    def test_recherche_demandee(self):
        main.lancer_recherche()
        self.assertEqual(main.lire_activite()["recherche"], {"etat": "demandee", "depuis": None})

    def test_recherche_en_cours_puis_finie(self):
        prise = self.il_y_a(5)
        self.recherche(passe_prise_le=prise)
        self.assertEqual(main.lire_activite()["recherche"], {"etat": "en_cours", "depuis": prise})
        self.recherche(derniere_passe={"le": self.il_y_a(1), "statut": "ok", "ajoutees": 0, "resume": ""})
        self.assertEqual(main.lire_activite()["recherche"]["etat"], "repos")

    def test_passe_trop_ancienne(self):
        self.recherche(passe_prise_le=self.il_y_a(60))
        self.assertEqual(main.lire_activite()["recherche"]["etat"], "repos")

    def test_lettres_listees(self):
        a = main.ajouter_offre(OffreManuelle(**offre(url="https://a.fr/1", titre="Alpha")))["id"]
        b = main.ajouter_offre(OffreManuelle(**offre(url="https://a.fr/2", titre="Beta")))["id"]
        c = main.ajouter_offre(OffreManuelle(**offre(url="https://a.fr/3", titre="Gamma")))["id"]
        d = main.ajouter_offre(OffreManuelle(**offre(url="https://a.fr/4", titre="Delta")))["id"]
        main.demander_lettre(b)
        main.demander_lettre(a)
        main.demander_lettre(c)
        main.demander_lettre(d)
        main.supprimer_offre(d)
        stockage.modifier("lettres.json", lambda l: l.setdefault(d, {}).update(statut="demandee", demandee_le=self.il_y_a(1)))
        stockage.modifier("lettres.json", lambda l: l[c].update(statut="prete", lettre="SECRET"))
        stockage.modifier("lettres.json", lambda l: l[a].update(demandee_le=self.il_y_a(10)))
        lettres = main.lire_activite()["lettres"]
        self.assertEqual([(l["offre_id"], l["titre"], l["entreprise"], l["statut"]) for l in lettres], [(a, "Alpha", "Acme", "demandee"), (b, "Beta", "Acme", "demandee")])
        main.prendre_demande_lettre()
        lettres = main.lire_activite()["lettres"]
        self.assertEqual(sorted(l["statut"] for l in lettres), ["demandee", "en_cours"])
        self.assertEqual([l["texte_recu"] for l in lettres], [False, False])
        en_cours = next(l for l in lettres if l["statut"] == "en_cours")
        stockage.modifier("lettres.json", lambda l: l[en_cours["offre_id"]].update(lettre="partielle"))
        self.assertTrue(next(l for l in main.lire_activite()["lettres"] if l["statut"] == "en_cours")["texte_recu"])
        stockage.modifier("lettres.json", lambda l: l[en_cours["offre_id"]].update(lettre="", cv=""))
        stockage.modifier("lettres.json", lambda l: l[en_cours["offre_id"]].update(maj_le=self.il_y_a(0)))
        apres = next(l for l in main.lire_activite()["lettres"] if l["statut"] == "en_cours")
        self.assertEqual(apres["depuis"], en_cours["depuis"])
        self.assertNotIn("SECRET", str(main.lire_activite()))

    def test_agents_mis_a_jour(self):
        main.prendre_demande()
        main.lire_annulation()
        agents = main.lire_activite()["agents"]
        self.assertIsNotNone(agents["veille"])
        self.assertIsNone(agents["lettre"])
        main.prendre_demande_lettre()
        self.assertIsNotNone(main.lire_activite()["agents"]["lettre"])


ENV_IMAP = {**ENV_SMTP, "SMTP_HOST": "smtp.gmail.com"}


def mail_recu(de="rh@acme.fr", objet="Re: Candidature", corps="Merci pour votre candidature.", identifiant="<r1@acme.fr>", en_reponse_a=None, quand=None, **entetes):
    m = EmailMessage()
    m["From"] = de
    m["To"] = "alain@exemple.fr"
    m["Subject"] = objet
    m["Message-ID"] = identifiant
    m["Date"] = (quand or datetime.now(timezone.utc) + timedelta(minutes=1)).strftime("%a, %d %b %Y %H:%M:%S +0000")
    if en_reponse_a:
        m["In-Reply-To"] = en_reponse_a
        m["References"] = en_reponse_a
    for cle, valeur in entetes.items():
        m[cle.replace("_", "-")] = valeur
    m.set_content(corps)
    return m.as_bytes()


class FausseImap:
    messages: dict = {}
    instances: list = []
    erreur = None

    def __init__(self, hote, port, ssl_context=None, timeout=None):
        if FausseImap.erreur:
            raise FausseImap.erreur
        self.args = (hote, port, timeout)
        self.appels = []
        FausseImap.instances.append(self)

    def login(self, utilisateur, mot_de_passe):
        self.appels.append(("login", utilisateur))

    def select(self, dossier, readonly=False):
        self.appels.append(("select", dossier, readonly))
        return "OK", [b"1"]

    def search(self, charset, *criteres):
        self.appels.append(("search", criteres))
        trouves = []
        for numero, brut in FausseImap.messages.items():
            m = email.message_from_bytes(brut)
            if criteres[2] == "HEADER":
                ok = criteres[4].strip('"') in (m.get(criteres[3]) or "")
            else:
                ok = criteres[3].strip('"') in (m.get("From") or "").lower()
            if ok:
                trouves.append(str(numero).encode())
        return "OK", [b" ".join(trouves)]

    def fetch(self, numero, partie):
        self.appels.append(("fetch", numero, partie))
        brut = FausseImap.messages[int(numero)]
        return "OK", [(b"%s (BODY[] {%d}" % (numero if isinstance(numero, bytes) else str(numero).encode(), len(brut)), brut), b")"]

    def logout(self):
        self.appels.append(("logout",))


class BaseCandidatures(Base):
    def setUp(self):
        super().setUp()
        FausseImap.messages, FausseImap.instances, FausseImap.erreur = {}, [], None
        boite.ETAT.update(derniere_verif=None, erreur="")
        self.id = main.ajouter_offre(OffreManuelle(**offre(entreprise="Acme")))["id"]
        main.modifier_profil(ProfilEntree(nom="Alain", lettre_modele="Bonjour", cv_modele="# Alain"))

    def lettre_prete(self, identifiant=None):
        identifiant = identifiant or self.id
        main.demander_lettre(identifiant)
        d = main.prendre_demande_lettre()
        main.enregistrer_lettre_agent(identifiant, AgentLettreEntree(jeton=d["jeton"], brut="=== LETTRE ===\nBonjour\n=== CV ===\n# Alain\ntexte", statut="prete"))

    def envoyer(self, identifiant=None, a="rh@acme.fr", relance=False):
        with mock.patch.dict(os.environ, ENV_SMTP), mock.patch.object(documents, "envoyer_mail") as envoyer:
            main.envoyer_candidature(identifiant or self.id, EnvoiEntree(a=a, objet="Candidature", corps="Bonjour", cv="adapte", relance=relance))
        return envoyer.call_args

    def verifier(self):
        with mock.patch.dict(os.environ, ENV_IMAP), mock.patch("boite.imaplib.IMAP4_SSL", FausseImap):
            boite.verifier()

    def candidature(self, identifiant=None):
        return main.lire_candidature_offre(identifiant or self.id)


class TestCandidatures(BaseCandidatures):
    def test_brouillon(self):
        vide = self.candidature()
        self.assertEqual((vide["brouillon"], vide["envois"], vide["reponses"], vide["evenements"], vide["relance_le"], vide["etape"]), (None, [], [], [], None, "a_preparer"))
        res = main.enregistrer_brouillon(self.id, BrouillonEntree(a="rh@", objet="Objet", corps="Corps", cv="origine"))
        self.assertEqual((res["brouillon"]["a"], res["brouillon"]["cv"], res["etape"]), ("rh@", "origine", "brouillon"))
        self.assertIsNotNone(res["brouillon"]["maj_le"])
        res = main.enregistrer_brouillon(self.id, BrouillonEntree(a="", objet="", corps="", cv="adapte"))
        self.assertEqual([e["type"] for e in res["evenements"]], ["brouillon"])
        for mauvais in ({"a": "x" * 321}, {"objet": "x" * 301}, {"objet": "a\nb"}, {"corps": "x" * 10001}, {"cv": "autre"}):
            with self.assertRaises(ValidationError, msg=str(mauvais)):
                BrouillonEntree(**{"a": "", "objet": "", "corps": "", "cv": "adapte", **mauvais})
        with self.assertRaises(HTTPException) as e:
            main.enregistrer_brouillon("inconnu", BrouillonEntree(a="", objet="", corps="", cv="adapte"))
        self.assertEqual(e.exception.status_code, 404)
        with self.assertRaises(HTTPException):
            main.lire_candidature_offre("inconnu")

    def test_envoi_et_historique(self):
        self.lettre_prete()
        main.enregistrer_brouillon(self.id, BrouillonEntree(a="rh@", objet="o", corps="c", cv="adapte"))
        with mock.patch.dict(os.environ, {**ENV_SMTP, "MAIL_FROM": "moi@exemple.fr"}), mock.patch("documents.smtplib.SMTP") as smtp:
            main.envoyer_candidature(self.id, EnvoiEntree(a="rh@acme.fr", objet="Candidature", corps="Bonjour", cv="adapte"))
            message = smtp.return_value.send_message.call_args.args[0]
        self.assertTrue(message["Message-ID"].endswith("@exemple.fr>"))
        self.assertIsNone(message["In-Reply-To"])
        c = self.candidature()
        self.assertIsNone(c["brouillon"])
        self.assertEqual((len(c["envois"]), c["envois"][0]["message_id"], c["envois"][0]["relance"], c["envois"][0]["a"]), (1, message["Message-ID"], False, "rh@acme.fr"))
        self.assertEqual([e["type"] for e in c["evenements"]], ["brouillon", "envoi"])
        self.assertEqual(c["etape"], "envoyee")
        attendu = datetime.fromisoformat(c["envois"][0]["le"]) + timedelta(days=7)
        self.assertEqual(datetime.fromisoformat(c["relance_le"]), attendu)
        self.assertEqual(main.lire_lettre(self.id)["envoyee_a"], "rh@acme.fr")
        self.assertEqual(main.lister_offres()[0]["statut"], "postulee")

    def test_relance_et_maximum(self):
        self.lettre_prete()
        with self.assertRaises(HTTPException) as e:
            self.envoyer(relance=True)
        self.assertEqual(e.exception.status_code, 409)
        self.envoyer()
        premier = self.candidature()["envois"][0]["message_id"]
        with mock.patch.dict(os.environ, {**ENV_SMTP, "RELANCE_JOURS": "3"}), mock.patch("documents.smtplib.SMTP") as smtp:
            main.envoyer_candidature(self.id, EnvoiEntree(a="rh@acme.fr", objet="Relance", corps="Bonjour", cv="adapte", relance=True))
            message = smtp.return_value.send_message.call_args.args[0]
        self.assertEqual((message["In-Reply-To"], message["References"]), (premier, premier))
        self.assertNotEqual(message["Message-ID"], premier)
        c = self.candidature()
        self.assertEqual(c["evenements"][-1]["type"], "relance")
        self.assertEqual(datetime.fromisoformat(c["relance_le"]), datetime.fromisoformat(c["envois"][1]["le"]) + timedelta(days=3))
        self.envoyer(relance=True)
        c = self.candidature()
        self.assertEqual(len(c["envois"]), 3)
        self.assertIsNone(c["relance_le"])
        self.assertFalse(c["a_relancer"])

    def test_a_relancer_et_etapes(self):
        self.assertEqual(self.candidature()["etape"], "a_preparer")
        self.lettre_prete()
        self.assertEqual(self.candidature()["etape"], "brouillon")
        self.envoyer()
        self.assertEqual((self.candidature()["etape"], self.candidature()["a_relancer"]), ("envoyee", False))
        passee = (datetime.now(timezone.utc) - timedelta(days=1)).isoformat()
        stockage.modifier("candidatures.json", lambda d: d[self.id].update(relance_le=passee))
        self.assertEqual((self.candidature()["etape"], self.candidature()["a_relancer"]), ("a_relancer", True))
        stockage.modifier("candidatures.json", lambda d: d[self.id]["reponses"].append({"le": passee, "de": "x", "objet": "", "extrait": "", "automatique": True, "vue": False, "message_id": "<a>"}))
        self.assertEqual(self.candidature()["etape"], "a_relancer")
        stockage.modifier("candidatures.json", lambda d: d[self.id]["reponses"].append({"le": passee, "de": "x", "objet": "", "extrait": "", "automatique": False, "vue": False, "message_id": "<b>"}))
        c = self.candidature()
        self.assertEqual((c["etape"], c["a_relancer"], c["reponses_non_lues"]), ("reponse", False, 1))
        main.modifier_offre(self.id, OffreModif(statut="entretien"))
        self.assertEqual(self.candidature()["etape"], "entretien")
        for statut in ("acceptee", "refusee", "ecartee"):
            main.modifier_offre(self.id, OffreModif(statut=statut))
            self.assertEqual(self.candidature()["etape"], "terminee")
        res = main.marquer_reponses_vues(self.id)
        self.assertEqual(res["reponses_non_lues"], 0)
        self.assertTrue(all(r["vue"] for r in res["reponses"]))

    def test_evenement_statut(self):
        main.modifier_offre(self.id, OffreModif(notes="rien"))
        self.assertEqual(self.candidature()["evenements"], [])
        main.modifier_offre(self.id, OffreModif(statut="entretien"))
        main.modifier_offre(self.id, OffreModif(statut="entretien"))
        evenements = self.candidature()["evenements"]
        self.assertEqual([(e["type"], e["texte"]) for e in evenements], [("statut", "entretien")])
        main.modifier_offre(self.id, OffreModif(statut="reponse"))
        self.assertEqual(main.lister_offres()[0]["statut"], "reponse")

    def test_liste(self):
        self.assertEqual(main.lister_candidatures(), [])
        b = main.ajouter_offre(OffreManuelle(**offre(url="https://a.fr/b", titre="Beta")))["id"]
        c = main.ajouter_offre(OffreManuelle(**offre(url="https://a.fr/c", titre="Gamma")))["id"]
        main.ajouter_offre(OffreManuelle(**offre(url="https://a.fr/d", titre="Delta")))
        self.lettre_prete(b)
        main.enregistrer_brouillon(c, BrouillonEntree(a="", objet="", corps="", cv="adapte"))
        self.lettre_prete()
        self.envoyer()
        stockage.modifier("candidatures.json", lambda d: d[self.id]["reponses"].append({"le": "2026-01-01T00:00:00+00:00", "de": "RH <rh@acme.fr>", "objet": "Re", "extrait": "Bonjour", "automatique": False, "vue": False, "message_id": "<x>"}))
        liste = main.lister_candidatures()
        self.assertEqual({e["offre"]["id"] for e in liste}, {self.id, b, c})
        self.assertEqual(liste[0]["offre"]["id"], self.id)
        mienne = liste[0]
        self.assertEqual(
            {k: mienne[k] for k in ("etape", "nb_envois", "nb_relances", "envoyee_a", "reponses_non_lues", "a_relancer")},
            {"etape": "reponse", "nb_envois": 1, "nb_relances": 0, "envoyee_a": "rh@acme.fr", "reponses_non_lues": 1, "a_relancer": False},
        )
        self.assertEqual(mienne["derniere_reponse"], {"le": "2026-01-01T00:00:00+00:00", "de": "RH <rh@acme.fr>", "objet": "Re", "extrait": "Bonjour", "automatique": False})
        self.assertEqual(sorted(mienne["offre"]), ["entreprise", "id", "lieu", "statut", "titre", "type", "url"])
        par_id = {e["offre"]["id"]: e for e in liste}
        self.assertEqual((par_id[b]["etape"], par_id[c]["etape"]), ("brouillon", "brouillon"))
        self.assertIsNone(par_id[b]["derniere_reponse"])
        self.assertIsNotNone(par_id[c]["brouillon_maj_le"])

    def test_ancien_envoi_migre(self):
        le = (datetime.now(timezone.utc) - timedelta(days=8)).isoformat()
        self.lettre_prete()
        stockage.modifier("lettres.json", lambda l: l[self.id].update(envoyee_le=le, envoyee_a="rh@acme.fr"))
        liste = main.lister_candidatures()
        self.assertEqual((liste[0]["etape"], liste[0]["nb_envois"], liste[0]["envoyee_a"], liste[0]["a_relancer"]), ("a_relancer", 1, "rh@acme.fr", True))
        main.lister_candidatures()
        c = self.candidature()
        self.assertEqual(len(c["envois"]), 1)
        self.assertEqual(c["envois"][0], {"le": le, "a": "rh@acme.fr", "objet": "", "corps": "", "cv": "", "relance": False, "message_id": ""})
        self.assertEqual(datetime.fromisoformat(c["relance_le"]), datetime.fromisoformat(le) + timedelta(days=7))
        with mock.patch.dict(os.environ, ENV_SMTP), mock.patch.object(documents, "envoyer_mail") as envoyer:
            main.envoyer_candidature(self.id, EnvoiEntree(a="rh@acme.fr", objet="Relance", corps="Bonjour", cv="adapte", relance=True))
        self.assertIsNone(envoyer.call_args.kwargs["references"])
        self.assertEqual(self.candidature()["evenements"][-1]["type"], "relance")

    def test_ancien_envoi_reponse_par_expediteur(self):
        le = (datetime.now(timezone.utc) - timedelta(days=2)).isoformat()
        self.lettre_prete()
        stockage.modifier("lettres.json", lambda l: l[self.id].update(envoyee_le=le, envoyee_a="rh@acme.fr"))
        main.modifier_offre(self.id, OffreModif(statut="postulee"))
        FausseImap.messages = {1: mail_recu()}
        self.verifier()
        recherches = [a[1] for a in FausseImap.instances[0].appels if a[0] == "search"]
        self.assertTrue(all("HEADER" not in r for r in recherches))
        c = self.candidature()
        self.assertEqual((len(c["reponses"]), c["etape"], c["relance_le"]), (1, "reponse", None))
        self.assertEqual(main.lister_offres()[0]["statut"], "reponse")

    def test_suppression_offre(self):
        self.lettre_prete()
        self.envoyer()
        main.supprimer_offre(self.id)
        self.assertNotIn(self.id, stockage.lire("candidatures.json"))

    def envoye_avec_id(self, a="rh@acme.fr"):
        self.lettre_prete()
        self.envoyer(a=a)
        return self.candidature()["envois"][0]["message_id"]

    def test_reponse_par_in_reply_to(self):
        mid = self.envoye_avec_id()
        FausseImap.messages = {
            1: mail_recu(de="Autre Personne <quelquun@autre.fr>", en_reponse_a=mid, corps="Oui\n\nLe lun. 1 déc. 2026 à 10:00, Alain a écrit :\n> Bonjour\n> candidature"),
            2: mail_recu(de="inconnu@ailleurs.fr", identifiant="<z@z>", corps="spam"),
        }
        self.verifier()
        c = self.candidature()
        self.assertEqual(len(c["reponses"]), 1)
        r = c["reponses"][0]
        self.assertEqual((r["de"], r["extrait"], r["automatique"], r["vue"], r["message_id"]), ("Autre Personne <quelquun@autre.fr>", "Oui", False, False, "<r1@acme.fr>"))
        self.assertEqual((c["etape"], c["relance_le"], c["reponses_non_lues"]), ("reponse", None, 1))
        self.assertEqual(c["evenements"][-1]["type"], "reponse")
        self.assertEqual(main.lister_offres()[0]["statut"], "reponse")
        self.assertIsNotNone(boite.ETAT["derniere_verif"])
        ouverts = [a[1] for i in FausseImap.instances for a in i.appels if a[0] == "fetch"]
        self.assertEqual(ouverts, [b"1"])

    def test_reponse_par_expediteur_et_dedoublonnage(self):
        self.envoye_avec_id()
        FausseImap.messages = {1: mail_recu(corps="Bonjour " + "x" * 800)}
        self.verifier()
        self.verifier()
        c = self.candidature()
        self.assertEqual(len(c["reponses"]), 1)
        self.assertEqual(len(c["reponses"][0]["extrait"]), 500)
        self.assertEqual([e["type"] for e in c["evenements"]].count("reponse"), 1)

    def test_adresse_partagee_prend_envoi_le_plus_recent(self):
        autre = main.ajouter_offre(OffreManuelle(**offre(url="https://a.fr/z", entreprise="Zeta")))["id"]
        self.envoye_avec_id()
        self.lettre_prete(autre)
        self.envoyer(identifiant=autre)
        FausseImap.messages = {1: mail_recu()}
        self.verifier()
        self.assertEqual(len(self.candidature(autre)["reponses"]), 1)
        self.assertEqual(self.candidature()["reponses"], [])

    def test_reponse_automatique(self):
        self.envoye_avec_id()
        FausseImap.messages = {
            1: mail_recu(identifiant="<a1@acme.fr>", Auto_Submitted="auto-replied"),
            2: mail_recu(identifiant="<a2@acme.fr>", objet="Absence du bureau"),
        }
        self.verifier()
        c = self.candidature()
        self.assertEqual([r["automatique"] for r in c["reponses"]], [True, True])
        self.assertEqual(main.lister_offres()[0]["statut"], "postulee")
        self.assertEqual((c["etape"], c["reponses_non_lues"]), ("envoyee", 0))
        self.assertIsNotNone(c["relance_le"])
        self.assertEqual([e["type"] for e in c["evenements"]], ["envoi"])

    def test_lecture_seule(self):
        mid = self.envoye_avec_id()
        FausseImap.messages = {1: mail_recu(en_reponse_a=mid), 2: mail_recu(identifiant="<q@q>", de="x@y.fr")}
        self.verifier()
        appels = FausseImap.instances[0].appels
        self.assertIn(("select", "INBOX", True), appels)
        self.assertEqual(FausseImap.instances[0].args, ("imap.gmail.com", 993, 30))
        self.assertEqual({a[0] for a in appels}, {"login", "select", "search", "fetch", "logout"})
        fetchs = [a for a in appels if a[0] == "fetch"]
        self.assertTrue(fetchs)
        self.assertTrue(all(a[2] == "(BODY.PEEK[])" for a in fetchs))

    def test_erreur_imap_rattrapee(self):
        self.envoye_avec_id()
        FausseImap.erreur = imaplib.IMAP4.error("AUTHENTICATIONFAILED mot-de-passe-secret")
        self.verifier()
        self.assertNotEqual(boite.ETAT["erreur"], "")
        self.assertNotIn("secret", boite.ETAT["erreur"])
        activite = main.lire_activite()["boite"]
        self.assertEqual((activite["active"], activite["derniere_verif"]), (False, None))

    def test_inactive_sans_envoi_ou_sans_hote(self):
        with mock.patch.dict(os.environ, ENV_IMAP), mock.patch("boite.imaplib.IMAP4_SSL", FausseImap):
            boite.verifier()
            self.assertEqual(FausseImap.instances, [])
        with mock.patch.dict(os.environ, ENV_SMTP):
            self.assertIsNone(boite.configuration())
        with mock.patch.dict(os.environ, {**ENV_SMTP, "IMAP_HOST": "imap.exemple.fr", "IMAP_PORT": "143"}):
            self.assertEqual((boite.configuration()["hote"], boite.configuration()["port"]), ("imap.exemple.fr", 143))

    def test_activite_boite(self):
        with mock.patch.dict(os.environ, ENV_IMAP):
            self.assertTrue(main.lire_activite()["boite"]["active"])


class TestParametres(BaseCandidatures):
    def maj(self, **champs):
        return main.modifier_parametres(ParametresEntree(**champs))

    def test_defauts(self):
        p = main.lire_parametres()
        self.assertEqual(p["defauts"]["sources"], p["sources"])
        self.assertEqual(len(p["sources"]), 6)
        self.assertTrue(all(s["active"] for s in p["sources"]))
        self.assertEqual(p["sources_exclues"], ["linkedin.com", "indeed.com", "indeed.fr"])
        self.assertEqual((p["relance_jours"], p["relances_max"], p["modele_lettres"]), (7, 2, "sonnet"))
        self.assertEqual((p["recherche_large"], p["boite_active"], p["boite_intervalle_min"]), (True, True, 10))
        self.assertIn("{poste}", p["mail_objet"])
        with mock.patch.dict(os.environ, {"RELANCE_JOURS": "4"}):
            self.assertEqual(main.lire_parametres()["relance_jours"], 4)

    def test_put_partiel(self):
        p = self.maj(relances_max=0)
        self.assertEqual((p["relances_max"], p["relance_jours"], len(p["sources"])), (0, 7, 6))
        p = self.maj(recherche_large=False, modele_lettres="opus")
        self.assertEqual((p["relances_max"], p["recherche_large"], p["modele_lettres"]), (0, False, "opus"))
        self.assertEqual(main.lire_parametres()["modele_lettres"], "opus")
        self.assertEqual(self.maj(sources=[], sources_exclues=[])["sources"], [])
        self.assertEqual(main.lire_parametres()["defauts"]["relances_max"], 2)

    def test_normalisation_et_doublons(self):
        p = self.maj(
            sources=[{"nom": " Un ", "url": "HTTPS://www.Exemple.FR/Emploi/", "active": False}],
            sources_exclues=["http://WWW.Mauvais.com/", "mauvais.com", "autre.fr"],
        )
        self.assertEqual(p["sources"], [{"nom": "Un", "url": "exemple.fr/Emploi".lower(), "active": False}])
        self.assertEqual(p["sources_exclues"], ["mauvais.com", "autre.fr"])
        deux = [{"nom": "A", "url": "a.fr", "active": True}, {"nom": "B", "url": "https://www.a.fr/", "active": True}]
        with self.assertRaises(ValidationError):
            self.maj(sources=deux)

    def test_source_et_exclusion_incompatibles(self):
        def refuse(**champs):
            with self.assertRaises(HTTPException) as e:
                self.maj(**champs)
            self.assertEqual(e.exception.status_code, 422)
            return e.exception.detail

        self.assertEqual(
            refuse(sources_exclues=["apec.fr"]),
            "APEC (apec.fr) est aussi dans les sites exclus : retire-le de l'une des deux listes.",
        )
        indeed = {"nom": "Indeed", "url": "indeed.com", "active": True}
        refuse(sources=[indeed])
        refuse(sources=[{**indeed, "url": "fr.indeed.com/emploi"}])
        self.assertEqual(main.lire_parametres()["sources_exclues"], ["linkedin.com", "indeed.com", "indeed.fr"])
        self.maj(sources=[{**indeed, "url": "indeedjobs.fr"}])
        self.maj(sources=[], sources_exclues=["apec.fr"])
        refuse(sources=[{"nom": "APEC", "url": "apec.fr", "active": False}])

    def test_validations(self):
        source = {"nom": "A", "url": "a.fr", "active": True}
        invalides = [
            {"sources": [{**source, "nom": ""}]},
            {"sources": [{**source, "nom": "x" * 81}]},
            {"sources": [{**source, "nom": "a\nb"}]},
            {"sources": [{**source, "url": "pas un domaine"}]},
            {"sources": [{**source, "url": "a.fr/" + "x" * 200}]},
            {"sources": [{**source, "url": "a.fr?x=1"}]},
            {"sources": [{**source, "active": "oui"}]},
            {"sources": [{"nom": f"s{i}", "url": f"s{i}.fr", "active": True} for i in range(51)]},
            {"sources_exclues": [f"s{i}.fr" for i in range(51)]},
            {"sources_exclues": ["localhost"]},
            {"relance_jours": 0}, {"relance_jours": 61}, {"relance_jours": "7"},
            {"relances_max": 6}, {"relances_max": -1},
            {"modele_lettres": "haiku"},
            {"boite_intervalle_min": 4}, {"boite_intervalle_min": 121},
            {"boite_active": "non"},
            {"mail_objet": "a\nb"}, {"mail_objet": "x" * 301},
            {"mail_corps": "x" * 5001}, {"mail_relance": "x" * 5001},
        ]
        for mauvais in invalides:
            with self.assertRaises(ValidationError, msg=str(mauvais)[:80]):
                self.maj(**mauvais)
        self.assertEqual(main.lire_parametres()["relance_jours"], 7)
        self.maj(relance_jours=60, relances_max=5, boite_intervalle_min=5, mail_objet="x" * 300, mail_corps="x" * 5000)

    def test_relances_suivent_les_parametres(self):
        self.maj(relance_jours=3, relances_max=1)
        self.lettre_prete()
        self.envoyer()
        c = self.candidature()
        self.assertEqual(datetime.fromisoformat(c["relance_le"]), datetime.fromisoformat(c["envois"][0]["le"]) + timedelta(days=3))
        self.envoyer(relance=True)
        self.assertIsNone(self.candidature()["relance_le"])
        self.maj(relances_max=0)
        autre = main.ajouter_offre(OffreManuelle(**offre(url="https://exemple.fr/2", entreprise="B")))["id"]
        self.lettre_prete(autre)
        self.envoyer(autre)
        self.assertIsNone(self.candidature(autre)["relance_le"])

    def test_boite_desactivee(self):
        self.lettre_prete()
        self.envoyer()
        self.maj(boite_active=False)
        self.verifier()
        self.assertEqual(FausseImap.instances, [])
        with mock.patch.dict(os.environ, ENV_IMAP):
            self.assertFalse(main.lire_activite()["boite"]["active"])
        self.maj(boite_active=True)
        self.verifier()
        self.assertEqual(len(FausseImap.instances), 1)
        with mock.patch.dict(os.environ, ENV_IMAP):
            self.assertTrue(main.lire_activite()["boite"]["active"])

    def test_intervalle_relu(self):
        self.assertEqual(boite.intervalle(), 600)
        self.maj(boite_intervalle_min=30)
        self.assertEqual(boite.intervalle(), 1800)

    def test_modele_ia_dans_la_demande(self):
        self.maj(modele_lettres="opus")
        main.demander_lettre(self.id)
        self.assertEqual(main.prendre_demande_lettre()["modele_ia"], "opus")
        main.demander_lettre(self.id)
        self.maj(modele_lettres="sonnet")
        self.assertEqual(main.prendre_demande_lettre()["modele_ia"], "sonnet")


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
