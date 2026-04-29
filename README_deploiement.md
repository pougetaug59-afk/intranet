# Pirates Paradise OS — Batch H1 livrables

**Statut** : H1.1, H1.2, H1.3 et H1.4 livrés
**Date** : 29 avril 2026

---

## Ce qui est livré

### Fichiers à déployer dans ton projet

```
/
├── index.html                ← refondu sur app.css + Cmd+K
├── ca.html                   ← page CA complète (control bar, KPIs, charts, scope toggle)
├── frequentation.html        ← page Fréquentation (fill ring, hourly, origines)
├── _construction.html        ← template unifié pour modules à venir (paramétré via ?module=xxx)
├── admin_todo.html           ← roadmap & to-do des 14 modules
│
├── alerts.html               ← redirige vers _construction.html?module=alerts
├── b2b.html                  ← redirige vers _construction.html?module=b2b
├── com.html                  ← redirige vers _construction.html?module=com
├── crm.html                  ← redirige vers _construction.html?module=crm
├── docs.html                 ← redirige vers _construction.html?module=docs
├── finance.html              ← redirige vers _construction.html?module=finance
├── gifts.html                ← redirige vers _construction.html?module=gifts
├── ops.html                  ← redirige vers _construction.html?module=ops
├── rh.html                   ← redirige vers _construction.html?module=rh
├── settings.html             ← redirige vers _construction.html?module=settings
├── tools.html                ← redirige vers _construction.html?module=tools
│
└── assets/
    ├── app.css               ← design system unifié (1500+ lignes)
    ├── app.js                ← (existant, à conserver)
    └── cmdk.js               ← Command palette Cmd+K
```

---

## Étapes de déploiement (5 minutes)

### 1. Sauvegarder l'existant (au cas où)

```bash
cd /chemin/vers/projet
mkdir -p _backup_$(date +%Y%m%d)
cp -r * _backup_$(date +%Y%m%d)/  2>/dev/null
```

### 2. Déployer le nouveau CSS

Place `app.css` dans `assets/`, supprime `dashboard.css` et `styles.css`.

### 3. Déployer la command palette

Place `cmdk.js` dans `assets/`. Aucune dépendance externe.

### 4. Remplacer les fichiers HTML

Écrase `index.html`, `ca.html`, `frequentation.html` par les nouvelles versions.

Ajoute `_construction.html`, `admin_todo.html` à la racine.

Écrase les 11 fichiers stubs (`alerts.html`, `b2b.html`, `com.html`, `crm.html`, `docs.html`, `finance.html`, `gifts.html`, `ops.html`, `rh.html`, `settings.html`, `tools.html`) par les nouvelles versions (de simples redirections).

### 5. Vérification rapide

Ouvre `index.html` en local — tu dois voir :

- [ ] Fond crème (`#FBF5E5`), pas navy foncé
- [ ] Topbar glass crème avec brand mark orange "PP"
- [ ] Carte parchemin "Bienvenue à bord, Capitaine"
- [ ] 3 KPI hero (CA, Couverts, Ticket moyen)
- [ ] Graph CA Chart.js orange + grille bleue claire
- [ ] Liens d'accès rapide à droite
- [ ] **Cmd+K (ou Ctrl+K)** ouvre la command palette
- [ ] Recherche "ca" → la première option est la page CA
- [ ] Click sur n'importe quel onglet de menu navigue correctement
- [ ] Click sur un module non implémenté (ex: B2B) affiche la page de construction avec son nom dynamique

---

## Comment ça marche

### Le pattern de redirection des stubs

Chaque ancien stub (ex: `b2b.html`) ne contient que 12 lignes :

```html
<meta http-equiv="refresh" content="0; url=./_construction.html?module=b2b">
<script>window.location.replace('./_construction.html?module=b2b');</script>
```

Quand l'utilisateur clique sur l'onglet B2B, il est instantanément redirigé vers `_construction.html?module=b2b`.

`_construction.html` lit alors le paramètre `module` dans l'URL et injecte le bon contenu : titre, description parchemin, objectif, fonctionnalités prévues, horizon, sources de données, et un textarea de feedback persistant en localStorage.

**Avantages** :
- Plus de dette technique : tous les fichiers ont des hashes différents
- Une seule source de vérité (`_construction.html`)
- Modifier la config d'un module = modifier un seul endroit (objet `MODULES` dans `_construction.html`)
- Quand un module sera implémenté pour de vrai, il suffira d'écraser le fichier de redirection par la vraie page

### La command palette Cmd+K

`cmdk.js` ajoute une command palette globale, comme dans Linear ou Vercel.

**Trigger** : Cmd+K (Mac) ou Ctrl+K (Windows/Linux), ou clic sur la searchbox.

**Index** : 14 pages OS, 8 outils tiers (Zelty, Zenchef, Sunday, Hey Pongo, Canva, n8n, Drive, Rtable), 3 actions rapides (imprimer, copier URL, recharger).

**Recherche fuzzy** : score basé sur titre prefix, mots, substring, keywords. Pas de dépendance externe.

**Navigation** : flèches haut/bas, Enter pour ouvrir, Esc pour fermer.

### La page admin_todo.html

Vue centralisée de l'avancement des 14 modules avec :

- 4 KPIs en haut (total, faits, en cours, planifiés)
- Filtres par statut et par horizon (H1 / H2 / H3 / H4)
- Liste cliquable de chaque module avec sa progress bar
- Légende

C'est ton tableau de pilotage de la roadmap.

---

## Choses à savoir / limitations

1. **Le composant React `app.jsx` n'a pas été modifié** dans ce batch — il reste utilisable en standalone. Pour le brancher dans `ca.html` ou `frequentation.html`, ce sera un sprint dédié (les pages actuelles sont en HTML/JS pur pour aller vite).

2. **Les données sont mockées** dans `index.html`, `ca.html` et `frequentation.html`. Le branchement n8n se fera quand on attaquera la couche métier (H2). Pour l'instant, les valeurs sont en dur dans le `<script>` en bas de chaque page.

3. **Le textarea de feedback** sur `_construction.html` est persisté en localStorage par module. Pas synchronisé multi-utilisateurs. Quand on aura un backend, on migrera vers Supabase ou similaire.

4. **L'auth Netlify Identity** existante n'est pas câblée à ces pages (elles supposent un utilisateur déjà loggé). Quand on attaquera H4.2 (auth role-based), on ajoutera une couche middleware.

5. **Les sources de données mockées** (Zelty, Zenchef, Sunday, Hey Pongo) sont mentionnées partout via les `src-tag` mais pas encore branchées. C'est cohérent avec la roadmap : H1 = visuel, H2 = câblage, H3 = prédictif.

---

## Prochaines étapes suggérées

Selon ton temps et tes priorités business :

**Option A — H2.5 : Funnel B2B** (3-5 jours)
Le module B2B est ta priorité business cohérente avec ta deck Canva. On crée la vraie page `b2b.html` qui remplace le stub : pipeline 5 étapes, top comptes, conversion rates.

**Option B — H2.1 : Brancher Zelty pour le food cost** (3-5 jours)
On attaque le KPI manquant le plus critique : food cost % via Zelty. Workflow n8n + carte dans le dashboard.

**Option C — H1.3 (full) : intégrer le composant React app.jsx**
Brancher le React analytics existant dans `ca.html` et `frequentation.html` à la place du HTML/JS actuel. Plus puissant mais plus invasif.

**Option D — H4.3 : Module Ops mobile-first**
Pour les équipes salle/cuisine. Attaque les besoins quotidiens des deskless workers.

Dis-moi laquelle te parle.
