// A saved choice is deterministic and leaves the browser's matchMedia methods intact.
export function visitWithTheme(route: string, theme: 'dark' | 'light' = 'dark') {
  cy.visit(route, {
    onBeforeLoad(win) {
      win.localStorage.setItem('theme', JSON.stringify(theme));
    },
  });
  cy.get('body').should('have.attr', 'data-theme', theme);
}
