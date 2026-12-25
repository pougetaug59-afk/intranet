# Tarot entre copains

Tarot français en ligne, à 3, 4 ou 5. Une personne crée une table, envoie le lien, et chacun joue depuis son navigateur (ordinateur ou téléphone), sans compte.

## Essayer sur son ordinateur

Il faut [Node.js](https://nodejs.org) 20 ou plus récent.

```bash
cd tarot
npm install
npm start        # http://localhost:3000
npm test         # tests des règles et du serveur
```

## Mettre en ligne

Le jeu a besoin d'un serveur Node qui tourne : un hébergement de pages statiques (GitHub Pages, etc.) ne suffit pas. Tout hébergeur Node acceptant les WebSockets convient, par exemple [Render](https://render.com) :

1. New > Web Service, puis choisir ce dépôt et la branche qui contient le dossier `tarot`.
2. Root Directory : `tarot`
3. Build Command : `npm install`
4. Start Command : `npm start`

Le port est lu dans la variable `PORT`. Il faut une seule instance : les parties sont gardées en mémoire. Elles sont donc perdues si le serveur redémarre ou s'endort.

## Règles appliquées

- Enchères en un tour : petite (×1), garde (×2), garde sans (×4), garde contre (×6). Si tout le monde passe, ou en cas de petit sec, on redistribue.
- À 5, le preneur appelle un roi (une dame s'il a les quatre rois). Le partenaire reste secret jusqu'à ce que la carte tombe. La première levée ne peut pas être entamée dans la couleur appelée, sauf avec la carte appelée.
- Écart sans roi ni bout ; atouts seulement si on ne peut pas faire autrement, et ils sont montrés.
- Poignées, petit au bout, chelem annoncé ou non, Excuse perdue à la dernière levée (sauf chelem).
- Marque : (25 + écart ± petit au bout) × contrat, plus poignées et chelem.

## Fichiers

- `game.js` : règles et marque
- `bot.js` : robots, qui ne voient que ce qu'un joueur verrait
- `server.js` : tables, connexions, pages
- `public/` : interface

Le serveur arbitre chaque coup et n'envoie à chacun que ses propres cartes.
