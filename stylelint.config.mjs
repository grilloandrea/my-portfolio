export default {
  extends: ['stylelint-config-standard'],
  ignoreFiles: ['dist/**', 'node_modules/**', 'coverage/**'],
  rules: {
    // BEM esplicito: blocco, blocco__elemento, blocco--modificatore.
    'selector-class-pattern':
      '^[a-z][a-z0-9]*(?:-[a-z0-9]+)*(?:__[a-z0-9]+(?:-[a-z0-9]+)*)?(?:--[a-z0-9]+(?:-[a-z0-9]+)*)?$',
    // I componenti sono isolati per prefisso: l'ordine di specificità tra blocchi non è un rischio.
    'no-descending-specificity': null,
  },
};
