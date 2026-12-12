# Visualiseur audio web

Une page HTML + JavaScript qui transforme un fichier audio en vidéo MP4 de visualisation.
Tout se passe dans le navigateur : pas de serveur, pas d'envoi de fichier.

## Lancer

Ouvrez `index.html` dans Chrome ou Edge (double-clic suffit, aucun build).
Pour servir le dossier en local si vous préférez : `npx http-server .` puis http://localhost:8080.

## Ce que fait l'app

- Import par bouton ou glisser-déposer (MP3, WAV, OGG, FLAC, M4A… tout ce que le navigateur décode). Une démo de 16 s est synthétisée au démarrage.
- 6 styles : **Barres** (spectre avec crêtes et reflet), **Ondes** (oscilloscope stéréo sur silhouette du spectre), **Cercles** (rayons autour d'un disque qui pulse sur les basses, particules), **Lignes** (paysage 3D de l'historique du spectre), **Fractales** (arbre à symétrie radiale piloté par basses, médiums et aigus), **Psyché** (kaléidoscope du spectre dans un tunnel de rétroaction : chaque image reprend la précédente agrandie, tournée et décalée en teinte ; zoom sur les basses, rotation sur les médiums, dérive des couleurs sur les aigus).
- Réglages : 6 palettes + 3 couleurs et fond libres, fond uni / halo réactif / image, sensibilité, lissage, réaction aux basses, densité, épaisseur, lueur, rotation, nombre de branches, miroir, titre et sous-titre, barre de progression. Les réglages sont mémorisés dans le navigateur.
- **Image de référence** : importez une photo ou une illustration ; ses couleurs dominantes sont extraites (k-means sur une version réduite de l'image) et deviennent les 3 couleurs et le fond du visualiseur. « Autre combinaison » propose un autre trio parmi les couleurs extraites.
- **Forme vectorielle (SVG)** : importez un SVG (logo, silhouette, pictogramme ; bouton ou glisser-déposer). Le style **Cercles** se transforme par moments en ce contour : les rayons se posent le long du tracé, puis reviennent au cercle. Modes : périodique (intervalle, durée sur la forme, durée de transition), sur les basses (déclenché par un coup de basse marqué, au plus une fois par intervalle), permanent ou désactivé. La forme est aussi présente dans l'export MP4.
- **Format d'image** : paysage 16:9, vertical 9:16, story (9:16 avec le texte remonté hors des zones couvertes par l'interface d'Instagram ou TikTok), carré 1:1, portrait 4:5, classique 4:3, cinéma 21:9, ou largeur × hauteur libres en pixels. La définition (720p, 1080p, 1440p, 4K) fixe le petit côté ; le bouton ⇄ inverse largeur et hauteur. La prévisualisation et l'export utilisent le même format, et chaque style s'adapte au rapport choisi. Les tailles libres sont ramenées aux limites de l'encodeur H.264 : dimensions paires, côtés de 144 à 4096 px, au plus 36 864 macroblocs (environ 9,4 millions de pixels, la 4K DCI).
- Export MP4 : 24, 30 ou 60 img/s ; trois niveaux de qualité ; morceau entier ou **extrait précis** : début et fin en minutes:secondes (`1:30`, `1:30.5`, `1m30`) ou en secondes (`90`), vérifiés par rapport à la durée du morceau. Boutons « Position actuelle » pour prendre le point de lecture, raccourcis 15 / 30 / 60 s, « Écouter l'extrait », et repère de l'extrait sous la barre de lecture. La vidéo contient exactement ce passage (image et son) ; l'analyse est pré-roulée sur les 2 s précédentes pour que lissage, historique et rétroaction soient dans le même état qu'en lecture continue, et la barre de progression part de zéro.

## Comment marche l'export

Le rendu est **hors ligne, image par image** (pas une capture d'écran en temps réel), donc la qualité est constante et indépendante de la puissance de la machine : une machine lente met juste plus de temps.

1. `js/analyse.js` calcule une FFT (4096 points, fenêtre de Hann) directement sur l'`AudioBuffer` décodé, à l'instant exact de chaque image. La prévisualisation utilise le même calcul, donc ce que vous voyez est ce qui sera exporté.
2. `js/styles.js` dessine l'image sur un canvas à la résolution finale.
3. `js/export.js` encode chaque image en **H.264** avec `VideoEncoder` (WebCodecs), l'audio en **AAC 256 kb/s** avec `AudioEncoder` (repli automatique en Opus si l'AAC n'est pas disponible), puis assemble le fichier avec [mp4-muxer](https://github.com/Vanilagy/mp4-muxer) 5.2.2 (copie locale dans `lib/`, licence MIT).

Débit vidéo : 0,08 / 0,16 / 0,30 bit par pixel et par image (Standard / Haute / Maximale), soit environ 5 / 10 / 19 Mb/s en 1080p30.

## Compatibilité

- **Chrome / Edge (Windows, macOS)** : H.264 + AAC, le cas idéal.
- **Chrome sous Linux** : pas d'encodeur AAC, l'audio sort en Opus dans le MP4 (lu par VLC, Chrome, Firefox, la plupart des lecteurs récents ; moins bien par certains logiciels Apple).
- **Firefox récent** : export possible, audio en Opus.
- **Safari** : dépend de la version (WebCodecs audio récent).

## Limites connues

- La vidéo est assemblée en mémoire : un morceau de 5 min en 4K qualité maximale dépasse 1 Go de RAM. Pour les longs morceaux en 4K, préférez la qualité Haute.
- La police Sora vient de Google Fonts ; hors ligne, le texte utilise la police système.

## Fichiers

```
index.html        structure de la page
style.css         mise en page de l'interface
js/media.js       palette extraite d'une image, lecture et échantillonnage des SVG
js/analyse.js     FFT et analyse (bandes, basses/médiums/aigus, historique, poids de la forme)
js/styles.js      rendu des 6 styles, lueur, texte
js/export.js      encodage WebCodecs + multiplexage MP4
js/app.js         interface, lecture, démo synthétisée, export
lib/mp4-muxer.js  bibliothèque de multiplexage MP4 (MIT)
```
