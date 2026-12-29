// A saved choice is deterministic and leaves the browser's matchMedia methods intact.
export function visitWithTheme(route: string, theme: 'dark' | 'light' = 'dark') {
  cy.visit(route, {
    onBeforeLoad(win) {
      win.localStorage.setItem('theme', JSON.stringify(theme));
    },
  });
  cy.get('body').should('have.attr', 'data-theme', theme);
}

// Owner browser tests must prove that the running app reads this run's seed
// before they create a session or modify records.
export function verifyFixtureApp() {
  cy.readFile('test-results/cypress/fixture.json').then(({ marker }: { marker: string }) => {
    cy.request('/api/projects?type=all').then(({ body }) => {
      expect(body).to.be.an('array');
      expect(body.some((project: { fixtureMarker?: string }) => project.fixtureMarker === marker)).to.eq(true);
    });
  });
}

export function loginFixtureOwner() {
  verifyFixtureApp();
  cy.visit('/admin/login');
  cy.get('input[name="username"]').type('ci-admin');
  cy.get('input[name="password"]').type('ci-only-fixture-password', { log: false });
  cy.contains('button', /^Login$/).click();
  cy.location('pathname').should('eq', '/admin/dashboard');
}
