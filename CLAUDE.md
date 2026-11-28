Tu vas implémenter un framework pour moi. Je suis un artiste numérique qui veux recréer en javascript pour navigateur firefox ou téléphone ses designs qu'il faisait avant sous cfdg fallery.
https://www.contextfreeart.org/gallery/view.php?id=3189&cc=no
https://www.contextfreeart.org/gallery/view.php?id=3182&cc=no
https://www.contextfreeart.org/gallery/view.php?id=3175&cc=no
https://www.contextfreeart.org/gallery/view.php?id=3174&cc=no
https://www.contextfreeart.org/gallery/view.php?id=1550&cc=no
https://www.contextfreeart.org/gallery/view.php?id=3200&cc=no

Au départ je ne m'intéressais qu'aux tableaux de médaillons à symétrie centrale. Maintenant le logiciel est généraliste : on peut faire de tout (formes, répétitions, symétries, pavages, récursions, graphe de boîtes).
Dans tout ce qui se lit (interface, guide, README, commentaires), on dit « figure » et pas « médaillon », « cercle » et pas « couronne ». Les noms internes (clé `medaillon`, `couronnes`) restent, pour que les anciens liens et fichiers s'ouvrent toujours.

Je ne tiens pas à conserver la syntaxe cfdg gallerie mais je veux pouvoir dans l'interface javascript tout choisir. Les motifs de base et leur combinaison et leur proba. Les couleurs. Nombre de lignes, nombres de colonnes de motifs.
Les motifs seront aléatoires mais avec une graine.

Les 6 œuvres d'origine sont obligatoires (fichiers dans exemples/cfdg, images dans exemples/imgs). Il faut pouvoir les retrouver.
On rajouteras un exemple deflocon avec des branches.
Le rendu doit être fidèle à Context Free : on compare avec cfdg (Context Free compilé en local) quand il y a un doute.

Tu crées une archive git locale qui est poussée sur github et sur le serveur personnel. Regarde ../braid-blackboard pour faire pareil.
