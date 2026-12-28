# ACM FST-SBZ — Mise en service de l'espace membre (Supabase)

## 1. Créer le projet Supabase
1. Allez sur https://supabase.com → **New project** → nom `acm-fst-sbz`, région la plus proche, mot de passe DB (à conserver).
2. Attendez que le projet soit prêt (~2 min).

## 2. Exécuter le schéma + règles de sécurité
1. Dans Supabase → **SQL Editor** → **New query**.
2. Copiez tout le contenu de `supabase/schema.sql` et cliquez **Run**.
3. Vérifiez qu'il n'y a aucune erreur. Ce script crée :
   - les tables (`posts`, `profiles`, `team_links`, `applications`, `missions`, `mission_comments`, `forums`, `forum_messages`, `site_content`, `activity_log`),
   - les **GRANT PostgreSQL** (`anon` / `authenticated`) + les **règles d'accès RLS** (sécurité serveur),
   - la table `claimed_posts` (clé primaire sur `post_id`) qui garantit physiquement qu'un poste unique ne peut jamais être attribué deux fois, même lors d'inscriptions simultanées,
   - les fonctions `available_posts()`, `submit_application()`, `forward_application()`, `release_post()`,
   - le trigger qui crée automatiquement le profil **et le forum privé** à chaque inscription,
   - le bucket Storage public `avatars`.

## 3. Brancher le site
Ouvrez `js/config.js` et remplacez :
```js
window.ACM_CONFIG = {
  supabaseUrl: "https://VOTRE-PROJECT.supabase.co",
  supabaseAnonKey: "sb_publishable_..."
};
```
- **Project URL** : Supabase → **Settings → General → Project URL** (de la forme `https://xxxx.supabase.co`, **sans** `/rest/v1/`).
- **Clé** : Supabase → **Settings → API Keys** → section **Publishable key** → ligne `default` → copier la valeur `sb_publishable_...`. (Si vous tenez absolument à l’ancienne clé `eyJ...` dite « anon », cliquez sur **View legacy API keys** dans la même section.)
- ⚠️ Ne jamais utiliser une clé secrète (`sb_secret_...` / `service_role`) dans le site.

## 4. Auth : réglages recommandés
Supabase → **Authentication → Providers → Email** : activé.
- **Confirm email** : désactivé pendant les tests (ou activé si vous voulez vérifier le Gmail avant l'accès).
- **URL Configuration** : `Site URL` = l'URL de votre site (ou `http://localhost:...`), et ajoutez cette URL dans **Redirect URLs**.

## 5. Premier compte : le Technicien
1. Ouvrez `login.html` → onglet **Sign Up**.
2. Choisissez le poste **Technicien du club** → créez le compte avec votre Gmail.
3. Le technicien a accès à : Inscriptions, Éditeur de l'accueil, Postes & membres, tous les forums et missions.
4. Ensuite, les 9 membres du bureau et les autres membres créent leur compte via `login.html` → **Sign Up**.
   - Chaque poste unique (Président, Vice-président, Secrétaire général, 6 responsables, Technicien) **disparaît de la liste dès qu'il est pris**.
   - Le technicien peut le libérer depuis **Postes & membres** (le compte est archivé, le poste réapparaît).

## 6. Flux des inscriptions
- Le formulaire `join.html` enregistre **en double** : Google Sheets (Apps Script déjà branché) **et** la table `applications` Supabase.
- **Seul le technicien** voit les nouvelles inscriptions (menu *Inscriptions*) → bouton **« Transmettre à RH »**.
- **La Responsable RH** voit uniquement les inscriptions transmises (menu *Recrutement RH*) → `En examen / Acceptée / Refusée` + notes.

## 7. Espace accueil modifiable par le technicien
Menu **Éditeur de l'accueil** :
- **Textes principaux** : formulaires pour les textes clés de `index.html`.
- **Contenu avancé (JSON)** : permet de remplacer n'importe quelle section (`"sections": {"#events": "<html>..."}`), les médias (`"media": {...}`), ou du HTML personnalisé (`"html": {"clé": "..."}`).
- Les modifications sont enregistrées dans `site_content` (clé `home`) et appliquées automatiquement à `index.html`.

## 8. Sécurité
- Toutes les règles sont appliquées **côté serveur par PostgreSQL/RLS** : un membre actif ne peut pas lire les inscriptions, ni les forums privés des autres pôles, ni modifier l'accueil.
- La clé utilisée dans le navigateur est uniquement la clé **Publishable / anon publique** ; les politiques RLS et les GRANTs protègent les données.

## 9. Mettre le site en ligne pour faire tester le club (le plus simple : Netlify Drop)
1. Allez sur https://app.netlify.com/drop (compte gratuit).
2. Glissez-déposez **tout le dossier `acm-fst-sbz-site`** (pas seulement `index.html` !) dans la zone prévue.
3. Netlify donne une URL publique en HTTPS, par exemple `https://acm-fst-sbz-test.netlify.app`.
4. **Important — mettre à jour Supabase** :
   - **Authentication → URL Configuration**
   - **Site URL** = `https://acm-fst-sbz-test.netlify.app`
   - **Redirect URLs** = ajouter `https://acm-fst-sbz-test.netlify.app/**`
   - (Vous pouvez garder `http://localhost:8000/**` en plus pour continuer à tester en local.)
5. Partagez l'URL avec le club : `index.html`, `join.html`, `login.html` et `member/index.html` fonctionnent immédiatement.

**À chaque modification locale** : dans Netlify → **Deploys** → glissez à nouveau le dossier (ou utilisez Netlify CLI / un dépôt GitHub pour un déploiement automatique).

**Domaine `.tn` plus tard** : Netlify → **Domain management → Add custom domain**, puis copiez les enregistrements DNS indiqués chez le registrar du `.tn` (HTTPS gratuit assuré par Netlify).

### Variante Vercel (CLI, sans dépôt Git)
Node.js est installé sur votre PC. Dans PowerShell :
```powershell
cd "C:\Users\win 10\OneDrive\Documents\Projet par défaut\acm-fst-sbz-site"
npx vercel
```
- Première fois : login dans le navigateur → **Continue with GitHub / GitLab / Email**.
- Réponses aux questions : **Set up and deploy? Yes** → **Which scope?** votre compte → **Link to existing project? No** → **Project name** `acm-fst-sbz` → **Directory** `./` → **Override settings? No** (Vercel détecte un site statique, `vercel.json` est déjà présent).
- Puis pour l’URL de production définitive : `npx vercel --prod`
- Vercel donne `https://acm-fst-sbz.vercel.app`. À chaque modification : relancez `npx vercel --prod`.
- Même étape Supabase obligatoire : **Site URL** = `https://acm-fst-sbz.vercel.app` et **Redirect URLs** = `https://acm-fst-sbz.vercel.app/**` (ajoutez aussi `https://acm-fst-sbz-*.vercel.app/**` si vous testez les déploiements de prévisualisation).

> Rappel : ne mettez **jamais** la clé `sb_secret_...` / `service_role` dans `js/config.js`. La clé `sb_publishable_...` est faite pour être publique.
