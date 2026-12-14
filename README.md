# Visualiseur audio web

Transformez un morceau de musique en vidéo de visualisation (spectre, ondes, formes, particules…), entièrement dans le navigateur.

- **100 % local** : HTML, CSS et JavaScript côté client. Pas de serveur, pas de build, pas d'envoi de fichier, aucune requête vers l'extérieur (même les polices sont embarquées). Fonctionne hors ligne.
- **Export vidéo de qualité** : rendu image par image, encodé avec WebCodecs en MP4 (H.264, HEVC, AV1) ou en WebM transparent.
- **Ce que vous voyez est ce qui sera exporté** : l'aperçu et l'export utilisent exactement le même calcul.

En ligne : https://psymon3.github.io/audio-visualiser-web/ (version de test de la branche `dev` : https://psymon3.github.io/audio-visualiser-web/dev/).

---

## Sommaire

1. [Démarrage rapide](#démarrage-rapide)
2. [Fonctionnalités](#fonctionnalités)
3. [Raccourcis clavier](#raccourcis-clavier)
4. [Compatibilité](#compatibilité)
5. [Comment ça marche](#comment-ça-marche)
6. [Structure du projet](#structure-du-projet)
7. [Développement et déploiement](#développement-et-déploiement)
8. [Limites connues](#limites-connues)
9. [Licences](#licences)

---

## Démarrage rapide

1. Ouvrez `index.html` dans Chrome ou Edge : un double-clic suffit, aucune installation.
   Pour servir le dossier en local (recommandé : l'export tourne alors en arrière-plan) : `npx http-server .` puis http://localhost:8080.
2. Importez un fichier audio (bouton ou glisser-déposer sur l'aperçu). Une démo de 16 s est synthétisée au démarrage.
3. Réglez le visualiseur dans les onglets du panneau : **Style**, **Animation**, **Couleurs**, **Texte**. Survolez (ou touchez) le **?** à côté d'un réglage pour savoir ce qu'il fait.
4. Dans l'onglet **Export**, choisissez le format d'image puis cliquez sur **Exporter** : la vidéo s'affiche dans la page, prête à être téléchargée.

Formats audio acceptés : tout ce que le navigateur décode (MP3, WAV, OGG, FLAC, M4A, AAC…).

---

## Fonctionnalités

### Styles de visualisation (11)

| Style | Description |
|---|---|
| **Barres** | Spectre en barres avec crêtes et reflet au sol. |
| **Ondes** | Oscilloscope stéréo sur une silhouette du spectre. |
| **Cercles** | Rayons autour d'un disque qui pulse sur les basses, particules. |
| **Lignes** | Paysage 3D de l'historique du spectre qui défile vers l'horizon. |
| **Fractales** | Arbre à symétrie radiale : basses = taille, médiums = ouverture, aigus = feuillage. |
| **Psyché** | Kaléidoscope du spectre dans un tunnel de rétroaction (zoom, rotation, dérive des couleurs). |
| **Spectro** | Spectrogramme défilant sur 12 s, graves en bas (au centre en mode miroir). |
| **Lissajous** | Goniomètre stéréo (gauche contre droite), compressé pour rester lisible dans les passages calmes. |
| **Blob** | Trois contours liquides emboîtés, déformés par le spectre. |
| **Particules** | Des milliers de particules dans un champ de flux, chacune liée à une bande de fréquence. |
| **Anneau** | Le classique des chaînes musicales : spectre en miroir en trois contours colorés (écho) autour de la pochette, ou d'un disque vinyle qui tourne sans image. |

Réglages du rendu : sensibilité, lissage, réaction aux basses, densité, épaisseur, lueur, rotation, nombre de branches, miroir. Le panneau n'affiche que les réglages qui ont un effet sur le style choisi.

### Forme vectorielle (SVG)

Importez un SVG (logo, silhouette, pictogramme) : **tous les styles** peuvent prendre sa forme.

| Style | Ce que fait la forme |
|---|---|
| Barres | La ligne de barres s'enroule sur le contour, chaque barre pousse le long de la normale. |
| Ondes | L'onde et la silhouette du spectre s'enroulent autour du contour. |
| Cercles | Les rayons se posent le long du contour. |
| Lignes | Le paysage devient un tunnel de formes emboîtées qui s'éloignent. |
| Fractales | Les arbres poussent depuis le contour, vers l'extérieur. |
| Psyché | L'anneau central devient le contour, entouré du spectre ; la rétroaction en fait un tunnel. |
| Spectro | La forme sert de pochoir : le spectrogramme n'apparaît qu'à l'intérieur. |
| Lissajous | Le repère devient le contour et la figure épouse la silhouette de la forme. |
| Blob | Les trois contours liquides se posent sur la forme. |
| Particules | Les particules sont attirées le long du contour et dessinent la forme. |
| Anneau | L'anneau et ses échos épousent la forme. |

Modes : **périodique** (intervalle, durée sur la forme, durée de transition), **sur les basses** (déclenché par un temps fort, au plus une fois par intervalle), **permanent** ou **désactivé**. La transition cercle ↔ forme est progressive, et les SVG à plusieurs tracés sont gérés.

**Lisibilité de la forme** (70 % par défaut) : pendant que la forme est affichée, le visualiseur se calme pour qu'elle reste reconnaissable. Un contour net, dans la couleur de la palette la plus contrastée avec le fond et souligné d'un liseré, est tracé par-dessus. L'amplitude du spectre autour du contour et la rotation diminuent. Secousse, zoom, éclair et aberration s'atténuent. Selon le style, les chapeaux des barres s'effacent, les arbres fractals raccourcissent, les traînées psychédéliques et la traînée du Lissajous se réduisent, et l'intérieur du pochoir du spectrogramme est légèrement teinté. À 0 %, rien ne change.

### Enchaînement des styles

Le visualiseur peut changer de style au fil du morceau, avec un **fondu enchaîné** : le style sortant s'efface en s'agrandissant légèrement pendant que le suivant apparaît (courbe douce, durée réglable de 0,3 à 6 s).

- **Sur la musique** : les changements sont placés aux changements de partie (variation du niveau et du timbre sur quelques secondes), puis calés sur l'attaque la plus proche. Le réglage « Écart minimal » évite les changements trop rapprochés.
- **Régulier** : un changement toutes les N secondes (4 à 60 s).
- Ordre **dans l'ordre** ou **au hasard** (le hasard est reproductible : l'aperçu et l'export donnent la même suite), et choix des styles inclus. Le morceau commence toujours par le style sélectionné.
- Les changements prévus sont marqués sous la barre de lecture, et le style en cours est mis en évidence dans le panneau.

### Thèmes et préréglages

- **6 thèmes prêts à l'emploi** : Néon, Rétro VHS, Minimal, Synthwave, Lo-fi et Club. Un thème ne change que l'apparence (style, couleurs, lueur, effets, police, progression) ; le format, l'export, les images et l'enchaînement restent tels quels.
- **Préréglages** : enregistrez vos réglages sous un nom, rappelez-les ou supprimez-les. Ils emportent aussi la forme SVG et le logo. Le titre, le sous-titre et l'extrait, propres au morceau, n'en font pas partie.
- **Fichier** : « Exporter » télécharge un `.json` (images comprises), « Importer » ou un glisser-déposer le recharge.
- **Lien de partage** : « Copier le lien » met tous les réglages dans l'adresse (`#p=…`, compressé). Rien n'est envoyé à un serveur, et les images n'y sont pas.
- Chaque application peut être **annulée**, et « Tout réinitialiser » revient aux réglages par défaut. Les valeurs lues dans un fichier ou un lien sont vérifiées une à une.

### Couleurs, fond et images

- 6 palettes prêtes, ou 3 couleurs et un fond libres.
- **Image de référence** : ses couleurs dominantes (k-means) deviennent la palette ; « Autre combinaison » en propose une autre.
- **Arrière-plan** : uni, halo réactif aux basses, image ou **vidéo en boucle**, avec mouvement lent façon Ken Burns, pulsation sur les basses et assombrissement réglable.
- **Vidéo de fond** : elle tourne en boucle, sans son, calée sur la position de lecture. À l'export, un MP4 (H.264, HEVC, VP9 ou AV1) est décodé image par image avec WebCodecs : l'image est exacte, dans le Worker comme dans la page. Les autres formats lus par le navigateur (WebM, MOV…) passent par un repli plus lent, dans la page. La vidéo est mémorisée localement (IndexedDB).
- **Image centrale** (pochette, logo) au centre des styles Anneau, Cercles, Fractales, Psyché, Blob et Particules, en disque ou carré arrondi ; elle pulse avec les basses. « Ses couleurs » en tire la palette.
- **Logo ou filigrane** (PNG, SVG…) dans un coin, taille et opacité réglables. Le titre et la progression se décalent pour ne pas le chevaucher.

### Temps forts et effets

- **Détection des temps forts** sur les basses, indépendante de la cadence (même résultat à 24, 30 ou 60 img/s). Un témoin s'allume à côté du titre « Effets ».
- **Tempo** : le BPM est détecté sur tout le morceau (enveloppe d'attaques, autocorrélation, puis suivi des temps par programmation dynamique, qui suit les petites variations de tempo). En mode « Tempo », les effets et les pulsations des styles tombent sur la grille : 2 fois par temps, chaque temps, un temps sur 2 ou chaque mesure (premier temps repéré sur les graves).
- **Effets** : secousse de caméra, zoom pulsé, éclair, aberration chromatique (sur les temps forts), grain, vignette, lignes de balayage.

### Texte et paroles

- **Lecture des tags** à l'import : titre, artiste et pochette sont repris du fichier (ID3v1/v2 des MP3, MP4/M4A, FLAC, Ogg Vorbis, Opus, WAV, AIFF). Un titre saisi à la main n'est jamais écrasé, et une pochette choisie à la main non plus.
- Titre et sous-titre : 6 polices (Sora, Montserrat, Bebas Neue, Playfair Display, Space Mono, Permanent Marker), 7 positions, couleur automatique ou de la palette, réaction au son.
- **Progression** incrustée : ligne ou **onde du morceau** (la partie jouée prend la couleur 1), et minuteur (écoulé, écoulé / durée, restant), en bas ou en haut, taille réglable. Pour un extrait, elle peut suivre l'extrait ou le morceau entier.
- **Paroles synchronisées** depuis un fichier `.lrc`, `.srt` ou `.vtt` : ligne courante et ligne suivante, en bas, au centre ou en haut, taille et décalage réglables.
- **Karaoké mot à mot** : la partie chantée se remplit de la couleur 1, avec un balayage continu dans chaque mot. Le minutage vient du fichier (LRC « enrichi » avec `<mm:ss.xx>` devant chaque mot, ou WebVTT avec repères en ligne) ; sinon il est estimé d'après la durée de chaque ligne.

### Format d'image

Paysage 16:9, vertical 9:16, story (texte remonté hors des zones couvertes par Instagram ou TikTok), carré 1:1, portrait 4:5, classique 4:3, cinéma 21:9, ou taille libre. Définition 720p, 1080p, 1440p ou 4K. Chaque style s'adapte au rapport choisi.

### Export

- **Codecs** : H.264 (MP4), HEVC (MP4), AV1 (MP4), **WebM VP9 transparent** (couche alpha, à superposer dans un logiciel de montage). Les codecs que le navigateur ne sait pas encoder sont grisés.
- 24, 30 ou 60 img/s ; trois niveaux de qualité.
- Morceau entier ou **extrait précis** (début et fin en `1:30`, `1:30.5`, `1m30` ou `90`), avec écoute de l'extrait.
- **Fondus** d'entrée et de sortie, à l'image et au son.
- **Flou de mouvement** : moyenne de 3, 5 ou 8 sous-images par image.
- **Écriture directe dans un fichier** (Chrome, Edge) : aucune limite de mémoire, idéal pour les longs morceaux en 4K.
- **Rendu en arrière-plan** dans un Worker : l'interface reste fluide pendant l'export.

### Ergonomie

- Panneau en **cinq onglets** (Style, Animation, Couleurs, Texte, Export) qui défile seul à côté de l'aperçu : sur un écran d'ordinateur, l'aperçu et la lecture restent toujours visibles. L'onglet ouvert est mémorisé, et l'onglet Export affiche l'avancement d'un export en cours.
- **Infobulles** : un **?** à côté de chaque réglage explique ce qu'il fait (survol, toucher, ou focus au clavier). Les boutons de style décrivent aussi leur style au survol.
- Panneau épuré : un réglage n'apparaît que s'il a un effet.
- Bouton « Réinitialiser » par section, plein écran, raccourcis clavier.
- Tous les réglages, la pochette, le logo, la forme SVG, les paroles et les préréglages sont mémorisés dans le navigateur.

---

## Raccourcis clavier

| Touche | Action |
|---|---|
| Espace | Lecture / pause |
| ← → | Reculer / avancer de 5 s (Maj : 1 s) |
| Début | Revenir au début |
| 1 … 9, 0 | Choisir un des 10 premiers styles |
| F | Plein écran |

---

## Compatibilité

| Navigateur | Export |
|---|---|
| Chrome / Edge (Windows, macOS) | H.264 + AAC, le cas idéal. HEVC selon le matériel. |
| Chrome sous Linux | Pas d'encodeur AAC : audio en Opus dans le MP4 (lu par VLC, Chrome, Firefox ; moins bien par certains logiciels Apple). |
| Firefox récent | Export possible, audio en Opus. |
| Safari | Dépend de la version (WebCodecs audio récent). |

L'écriture directe dans un fichier demande Chrome ou Edge (File System Access). Ouverte en `file://`, la page fonctionne entièrement, mais l'export se fait dans la page plutôt que dans un Worker.

---

## Comment ça marche

Le rendu est **hors ligne, image par image** (pas une capture d'écran en temps réel) : la qualité est constante et ne dépend pas de la puissance de la machine, une machine lente met juste plus de temps.

1. **Analyse** (`js/analyse.js`) : FFT de 4096 points (fenêtre de Hann) calculée directement sur l'`AudioBuffer`, à l'instant exact de chaque image ; bandes logarithmiques, basses / médiums / aigus, temps forts, historiques. Pour un extrait, l'analyse est pré-roulée sur les secondes qui précèdent pour que lissage, historique et rétroaction soient dans le même état qu'en lecture continue.
2. **Rendu** (`js/styles.js`, `js/styles-plus.js`, `js/sequence.js`) : chaque image est dessinée sur un canvas (OffscreenCanvas dans le Worker) à la résolution finale, puis lueur, effets, texte, paroles et fondus. Pendant un enchaînement, les deux styles sont dessinés sur des calques séparés puis mélangés.
3. **Encodage** (`js/export.js`) : vidéo avec `VideoEncoder`, audio en AAC 256 kb/s avec `AudioEncoder` (Opus en repli et pour le WebM), puis multiplexage avec [mp4-muxer](https://github.com/Vanilagy/mp4-muxer) ou `js/webm.js` (WebM avec alpha en BlockAdditions, SeekHead et Cues).

Débit vidéo H.264 : 0,08 / 0,16 / 0,30 bit par pixel et par image (Standard / Haute / Maximale), soit environ 5 / 10 / 19 Mb/s en 1080p30. HEVC : 70 % de ce débit, AV1 : 65 %, VP9 : 90 % (plus un quart pour la couche alpha).

---

## Structure du projet

```
index.html          structure de la page
style.css           mise en page de l'interface
fonts/fonts.css     polices embarquées (woff2 en data: URL), licences dans fonts/licences/
js/media.js         palette extraite d'une image, lecture des SVG, lecture des paroles (.lrc, .srt, .vtt)
js/tags.js          lecture des tags des fichiers audio (titre, artiste, pochette)
js/tempo.js         détection du tempo et grille des temps
js/bgvideo.js       vidéo de fond : démultiplexage MP4 et décodage image par image (WebCodecs)
js/analyse.js       FFT et analyse (bandes, temps forts, historiques, poids et lisibilité de la forme SVG)
js/styles.js        6 premiers styles, forme SVG partagée, image centrale, fond, lueur, effets, logo, texte, progression, paroles, fondus
js/styles-plus.js   styles Spectro, Lissajous, Blob, Particules et Anneau
js/sequence.js      enchaînement des styles (détection des changements de partie, fondus)
js/webm.js          multiplexeur WebM (VP9 + alpha, Opus)
js/export.js        encodage WebCodecs, multiplexage, écriture sur disque, lancement du Worker
js/worker.js        Worker d'export (OffscreenCanvas)
js/app.js           interface (onglets, infobulles), lecture, thèmes et préréglages, démo synthétisée, raccourcis, export
lib/mp4-muxer.js    bibliothèque de multiplexage MP4 (MIT)
.github/workflows/  déploiement GitHub Pages
```

---

## Développement et déploiement

- Aucune dépendance à installer, aucun build : on modifie les fichiers et on recharge la page.
- **Branches** : `dev` pour le développement, `main` pour la version publiée (protégée, mise à jour par pull request depuis `dev`).
- **GitHub Pages** (`.github/workflows/pages.yml`) : à chaque push sur `main` ou `dev`, le site est reconstruit ; `main` est servi à la racine, `dev` dans `/dev/`.
- Pour déboguer dans la console : `AV.debug` donne accès à l'audio chargé, à la lecture et à l'analyseur ; `AV.P` contient tous les réglages.

---

## Limites connues

- Sans « Écrire directement dans un fichier », la vidéo est assemblée en mémoire : un morceau de 5 min en 4K qualité maximale dépasse 1 Go de RAM. Cochez l'option pour les longs morceaux en 4K.
- L'export WebM transparent lit chaque image en mémoire (couleur non prémultipliée) : il est plus lent que le MP4, surtout en 4K.
- Les polices ne couvrent que les alphabets latins (latin et latin étendu) ; les autres caractères s'affichent avec la police système.
- La détection du tempo suppose un tempo à peu près régulier ; elle peut trouver le double ou la moitié du vrai tempo (changez alors la cadence). Le karaoké estimé (sans minutage par mot dans le fichier) reste approximatif.
- Vidéo de fond dans un autre format que MP4 : l'export se fait dans la page, plus lentement, et peut être décalé d'une image par endroits.

---

## Licences

- Code du projet : voir `LICENSE`.
- [mp4-muxer](https://github.com/Vanilagy/mp4-muxer) 5.2.2 : MIT (`lib/mp4-muxer.LICENSE`).
- Polices (paquets @fontsource 5.3.1) : SIL Open Font License 1.1 ; Permanent Marker : Apache 2.0 (`fonts/licences/`).
