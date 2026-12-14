# Visualiseur audio web

Une page HTML + JavaScript qui transforme un fichier audio en vidéo de visualisation (MP4 H.264, HEVC ou AV1, ou WebM transparent).
Tout se passe dans le navigateur : pas de serveur, pas d'envoi de fichier, aucune requête vers l'extérieur (les polices sont embarquées dans `fonts/fonts.css`). L'application fonctionne hors ligne.

## Lancer

Ouvrez `index.html` dans Chrome ou Edge (double-clic suffit, aucun build).
Pour servir le dossier en local si vous préférez : `npx http-server .` puis http://localhost:8080.

## Ce que fait l'app

- Import par bouton ou glisser-déposer (MP3, WAV, OGG, FLAC, M4A… tout ce que le navigateur décode). Une démo de 16 s est synthétisée au démarrage.
- 10 styles : **Barres** (spectre avec crêtes et reflet), **Ondes** (oscilloscope stéréo sur silhouette du spectre), **Cercles** (rayons autour d'un disque qui pulse sur les basses, particules), **Lignes** (paysage 3D de l'historique du spectre), **Fractales** (arbre à symétrie radiale piloté par basses, médiums et aigus), **Psyché** (kaléidoscope du spectre dans un tunnel de rétroaction : chaque image reprend la précédente agrandie, tournée et décalée en teinte ; zoom sur les basses, rotation sur les médiums, dérive des couleurs sur les aigus), **Spectro** (spectrogramme défilant sur 12 s, graves en bas ; en miroir, graves au centre), **Lissajous** (goniomètre stéréo gauche/droite, compressé pour rester lisible dans les passages calmes), **Blob** (trois contours liquides emboîtés déformés par le spectre), **Particules** (des milliers de particules dans un champ de flux, chacune liée à une bande de fréquence, projetées vers l'extérieur sur les temps forts).
- Réglages : 6 palettes + 3 couleurs et fond libres, fond uni / halo réactif / image, sensibilité, lissage, réaction aux basses, densité, épaisseur, lueur, rotation, nombre de branches, miroir, titre et sous-titre, barre de progression. Les réglages sont mémorisés dans le navigateur.
- **Temps forts** : détection des coups de basse (énergie brute des graves comparée à sa moyenne glissante + 1,4 écart type, réglée sur le pas de temps : même résultat à 24, 30 ou 60 img/s). Elle pilote les effets, le texte réactif et le mode « sur les basses » de la forme SVG. Un témoin s'allume à côté du titre « Effets ».
- **Effets** : secousse de caméra, zoom pulsé, éclair, aberration chromatique (sur les temps forts), grain, vignette, lignes de balayage.
- **Image centrale** (pochette, logo) : au centre des styles Cercles, Fractales, Psyché, Blob et Particules, en disque ou carré arrondi, taille réglable ; elle pulse avec les basses et s'efface quand Cercles prend la forme SVG. Mémorisée dans le navigateur.
- **Image de fond animée** : zoom et panoramique lents (façon Ken Burns) et pulsation sur les basses, réglables.
- **Texte** : six polices (Sora, Montserrat, Bebas Neue, Playfair Display, Space Mono, Permanent Marker), sept positions (haut, centre, bas ; gauche, centre, droite), couleur automatique ou reprise de la palette, réaction au son (le titre grossit et s'illumine sur les temps forts).
- **Paroles synchronisées** : fichier `.lrc` (balises multiples et `[offset:]` gérées) ou `.srt` / `.vtt`, par bouton ou glisser-déposer. Ligne courante (coupée en deux si elle est trop longue) et ligne suivante en plus petit, en bas, au centre ou en haut ; taille et décalage réglables.
- **Image de référence** : importez une photo ou une illustration ; ses couleurs dominantes sont extraites (k-means sur une version réduite de l'image) et deviennent les 3 couleurs et le fond du visualiseur. « Autre combinaison » propose un autre trio parmi les couleurs extraites.
- **Forme vectorielle (SVG)** : importez un SVG (logo, silhouette, pictogramme ; bouton ou glisser-déposer). Le style **Cercles** se transforme par moments en ce contour : les rayons se posent le long du tracé, puis reviennent au cercle. Modes : périodique (intervalle, durée sur la forme, durée de transition), sur les basses (déclenché par un coup de basse marqué, au plus une fois par intervalle), permanent ou désactivé. La forme est aussi présente dans l'export MP4.
- **Format d'image** : paysage 16:9, vertical 9:16, story (9:16 avec le texte remonté hors des zones couvertes par l'interface d'Instagram ou TikTok), carré 1:1, portrait 4:5, classique 4:3, cinéma 21:9, ou largeur × hauteur libres en pixels. La définition (720p, 1080p, 1440p, 4K) fixe le petit côté ; le bouton ⇄ inverse largeur et hauteur. La prévisualisation et l'export utilisent le même format, et chaque style s'adapte au rapport choisi. Les tailles libres sont ramenées aux limites de l'encodeur H.264 : dimensions paires, côtés de 144 à 4096 px, au plus 36 864 macroblocs (environ 9,4 millions de pixels, la 4K DCI).
- Export : 24, 30 ou 60 img/s ; trois niveaux de qualité ; morceau entier ou **extrait précis** : début et fin en minutes:secondes (`1:30`, `1:30.5`, `1m30`) ou en secondes (`90`), vérifiés par rapport à la durée du morceau. Boutons « Position actuelle » pour prendre le point de lecture, raccourcis 15 / 30 / 60 s, « Écouter l'extrait », et repère de l'extrait sous la barre de lecture. La vidéo contient exactement ce passage (image et son) ; l'analyse est pré-roulée sur les 2 s précédentes pour que lissage, historique et rétroaction soient dans le même état qu'en lecture continue, et la barre de progression part de zéro.
- **Fondus** d'entrée et de sortie (0 à 5 s) sur l'image (vers la couleur de fond, ou vers la transparence) et sur le son.
- **Flou de mouvement** : chaque image est la moyenne de 3, 5 ou 8 sous-images réparties sur un obturateur à 180°. Rendu plus « cinéma », export d'autant plus long.
- **Codecs** : H.264 (MP4), HEVC et AV1 (MP4, quand le navigateur sait les encoder ; les options indisponibles sont grisées), et **WebM VP9 transparent** : couche alpha encodée comme une seconde piste VP9 rangée dans les BlockAdditions (comme ffmpeg), audio Opus, aperçu sur damier. À superposer dans un logiciel de montage.
- **Écriture directe dans un fichier** (Chrome, Edge) : la vidéo est écrite au fur et à mesure dans le fichier choisi, sans limite de mémoire.
- **Rendu en arrière-plan** : l'analyse, le dessin (OffscreenCanvas) et l'encodage tournent dans un Worker, l'interface reste fluide. Si le Worker ne peut pas démarrer (page ouverte en `file://`), l'export se fait dans la page, avec le même résultat.
- **Panneau épuré** : un réglage n'apparaît que s'il a un effet : Densité, Rotation, Branches, Miroir et Réaction aux basses selon le style choisi ; la section Image centrale pour les styles qui l'affichent, la section Forme SVG pour Cercles ; les options de l'image, de la forme et des paroles une fois le fichier importé ; police, couleur et réaction du texte s'il y a un titre ; grain, vignette et balayage hors export transparent.
- **Ergonomie** : plein écran (bouton sur l'aperçu ou touche F), bouton « Réinitialiser » par section, raccourcis clavier (Espace, ← → par 5 s, Maj + ← → par 1 s, Début, 1 … 9 et 0 pour les styles).

## Comment marche l'export

Le rendu est **hors ligne, image par image** (pas une capture d'écran en temps réel), donc la qualité est constante et indépendante de la puissance de la machine : une machine lente met juste plus de temps.

1. `js/analyse.js` calcule une FFT (4096 points, fenêtre de Hann) directement sur l'`AudioBuffer` décodé, à l'instant exact de chaque image. La prévisualisation utilise le même calcul, donc ce que vous voyez est ce qui sera exporté.
2. `js/styles.js` dessine l'image sur un canvas à la résolution finale.
3. `js/export.js` encode chaque image avec `VideoEncoder` (WebCodecs : H.264, HEVC, AV1 ou VP9), l'audio en **AAC 256 kb/s** avec `AudioEncoder` (repli automatique en Opus si l'AAC n'est pas disponible ; Opus en WebM), puis assemble le fichier avec [mp4-muxer](https://github.com/Vanilagy/mp4-muxer) 5.2.2 (copie locale dans `lib/`, licence MIT) ou avec `js/webm.js` (WebM avec alpha, SeekHead et Cues).
4. Tout cela tourne dans `js/worker.js` quand c'est possible. En mémoire, le MP4 est « fast start » (index en tête) ; écrit directement sur le disque, l'index est en fin de fichier.

Débit vidéo H.264 : 0,08 / 0,16 / 0,30 bit par pixel et par image (Standard / Haute / Maximale), soit environ 5 / 10 / 19 Mb/s en 1080p30. HEVC : 70 % de ce débit, AV1 : 65 %, VP9 : 90 % (plus un quart pour la couche alpha).

## Compatibilité

- **Chrome / Edge (Windows, macOS)** : H.264 + AAC, le cas idéal.
- **Chrome sous Linux** : pas d'encodeur AAC, l'audio sort en Opus dans le MP4 (lu par VLC, Chrome, Firefox, la plupart des lecteurs récents ; moins bien par certains logiciels Apple).
- **Firefox récent** : export possible, audio en Opus.
- **Safari** : dépend de la version (WebCodecs audio récent).

## Limites connues

- Sans « Écrire directement dans un fichier », la vidéo est assemblée en mémoire : un morceau de 5 min en 4K qualité maximale dépasse 1 Go de RAM. Cochez l'option pour les longs morceaux en 4K.
- L'export WebM transparent lit chaque image en mémoire (couleur non prémultipliée) : il est plus lent que le MP4, surtout en 4K.

## Fichiers

```
index.html        structure de la page
style.css         mise en page de l'interface
js/media.js       palette extraite d'une image, échantillonnage des SVG, lecture des paroles (.lrc, .srt)
js/analyse.js     FFT et analyse (bandes, basses/médiums/aigus, temps forts, historiques, poids de la forme)
js/styles.js      rendu des 6 premiers styles, image centrale, fond animé, lueur, effets, texte, paroles, fondus
js/styles-plus.js styles Spectro, Lissajous, Blob et Particules
js/webm.js        multiplexeur WebM (VP9 + alpha, Opus)
js/export.js      encodage WebCodecs, multiplexage, écriture sur disque, lancement du Worker
js/worker.js      Worker d'export (OffscreenCanvas)
js/app.js         interface, lecture, démo synthétisée, raccourcis, export
lib/mp4-muxer.js  bibliothèque de multiplexage MP4 (MIT)
fonts/fonts.css   polices embarquées en woff2 (latin et latin étendu), licences dans fonts/licences/
```
