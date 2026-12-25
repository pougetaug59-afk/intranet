# Tarot entre copains

Tarot à annonces, avec les atouts seuls, en ligne à 3 ou 4. Une personne crée une table, envoie le lien, et chacun joue depuis son navigateur (ordinateur ou téléphone), sans compte.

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

## Règles

- Chacun reçoit une couleur qui sert de points : 14 cartes, du roi à l'as.
- On joue avec les 21 atouts et le joker (l'Excuse). L'atout le plus fort remporte le pli, et le gagnant entame le suivant. On joue la carte qu'on veut.
- Tours à 5, 4, 3, 2 puis 1 carte, et on recommence à 5. Le tour à 1 carte est une option du salon.
- On mélange une seule fois, au début de la partie. Chacun garde ses plis ; à la fin du tour, les tas passent sous le paquet, en commençant par celui du joueur après le donneur. Puis on distribue par le dessus, une carte à la fois, en commençant après le donneur.
- Chacun annonce son nombre de plis ; le donneur parle en dernier. Le total des annonces ne peut pas être égal au nombre de cartes en main.
- On perd un point par pli d'écart avec son annonce, en plus ou en moins.
- Tour à 1 carte : on voit la carte des autres mais pas la sienne, et on annonce si on a la plus forte.
- Le joker vaut 0 ou 22, au choix de son propriétaire au moment de le poser.
- La partie s'arrête dès qu'un joueur a perdu son dernier point, après l'as.

## Fichiers

- `game.js` : règles
- `bot.js` : robots, qui ne voient que ce qu'un joueur verrait
- `server.js` : tables, connexions, pages
- `public/` : interface, et les dessins des cartes dans `public/cards/` (0 à 21 et joker)

Le serveur arbitre chaque coup et n'envoie à chacun que ses propres cartes.
