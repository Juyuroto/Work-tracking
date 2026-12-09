-- +goose Up
insert into profile (data) values ($json$
{
  "recherche": [
    {"type": "stage", "debut": "2027-04", "fin": "2027-07"},
    {"type": "alternance", "debut": "2027-09", "commentaire": "3e année, rythme école/entreprise"}
  ],
  "domaines": ["infrastructure réseau", "DevOps", "infrastructure cloud", "administration systèmes"],
  "technos_plus": ["Linux", "Proxmox", "Terraform", "Ansible", "Docker", "Kubernetes", "OpenShift", "AWS", "pfSense", "CI/CD"],
  "lieux": {"prioritaires": ["Bordeaux", "Mérignac", "Talence", "Bègles"], "remote_accepte": true, "ailleurs": "à signaler seulement si score ≥ 85"},
  "exclusions": ["postes 100 % développement applicatif", "support N1 pur", "commercial"],
  "entreprises_cibles": [],
  "entreprises_exclues": [],
  "score_min_notification": 80
}
$json$::jsonb);

-- +goose Down
delete from profile;
