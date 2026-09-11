# Feedback app

## Style de l'application

L'application est très moche pour plusieurs raisons :

- Un style qui ressemble aux applications qui sortaient en 2015,
- Des émojis à la place de vrais icons en svg
- le site est très statique : pas une seule animation, aucun hover sur les boutons

Je veux que tu améliores l'application en utilisant en utilisant des meilleurs couleurs, en rajoutant des animations (par exemple quand on déploie un drop down), des vrais icons, en ayant pourquoi des meilleurs polices etc. En gros fait en sorte que l'application soit plus belle que les side project basique d'une application android.

L'application doit avoir un style moderne, avec des animations et des transitions fluides, et un design qui donne envie de l'utiliser.

## Fonctionnalités de l'application

### Liste de course

- Il manque un Autocomplete pour les ingrédients
- La génération des plats ne fonctionne pas, je ne peux rien ajouter car "Aucun plat ne correspond. Ajoutez des recettes ou élargissez les filtres." alors que ce n'est pas vrai
- Les icons sont moches, il manque des hover, ça devrait être des icons buttons
- Il manque un bouton pour supprimer un ingrédient de la liste de course
- L'affichage du détail d'un ingrédient ne sert à rien, je préfère que quand je clique dessus ça toggle son état de sélection dans la liste de course
- Il manque une animation quand je clique sur un ingrédient, je veux qu'il glisse du haut vers le bas de la liste de course quand je le sélectionne, et qu'il glisse du bas vers le haut quand je le désélectionne (au moins qu'il ne soit plus parmis les éléments sélectionnés)

### Recettes

- Il manque un bouton de retour sur la page de détail d'une recette
- Il faudrait rajouter un bouton d'action rapide pour ajouter la recette à la liste de course directement

### Statistiques

- Les recettes et les ingrédients sont comptés dans les statistiques directement quand je les ajoute à la liste de course, ce qui est faux. Il faudrait que ce soit compté quand je valide la liste de course.

## Code

- À moins que ce soit nécessaire, je ne veux pas que tu fasses de types comme Aisle, plutot que de faire un type, je préfère que tu fasses un enum.
- Le code est peu lisible, je veux que tu aères le code, et que tu ne fasses de if inline
- Je veux que tu explique de façon détaillé les différents choix d'architecture que tu as fait. Soit critique par rapport à ces choix.
- Il y a plein de dossier qui sont vides, je veux que tu les supprimes pour que le projet soit plus propre.

## Autres

Tu es libre d'utiliser des librairies pour améliorer l'application, mais je veux que tu me donnes un rapport détaillé de ce que tu as fait, et que tu me donnes les liens vers les librairies que tu as utilisé.

Typiquement pour rajouter des composants d'UI ou des animations.