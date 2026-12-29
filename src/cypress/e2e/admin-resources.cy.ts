describe('Owner resource management on a disposable fixture', () => {
  beforeEach(() => {
    // Read through the app before any login creates a session or mutates data.
    cy.readFile('test-results/cypress/fixture.json').then(({ marker }: { marker: string }) => {
      cy.request('/api/projects?type=all').then(({ body }) => {
        expect(body).to.be.an('array');
        expect(body.some((project: { fixtureMarker?: string }) => project.fixtureMarker === marker)).to.eq(true);
      });
    });
  });

  it('blocks anonymous access', () => {
    cy.visit('/admin/data/projects');
    cy.location('pathname').should('eq', '/admin/login');
  });

  it('validates JSON, then creates, edits, and deletes a project', () => {
    cy.visit('/admin/login');
    cy.get('input[name="username"]').type('ci-admin');
    cy.get('input[name="password"]').type('ci-only-fixture-password', { log: false });
    cy.contains('button', /^Login$/).click();
    cy.location('pathname').should('eq', '/admin/dashboard');
    cy.visit('/admin/data/projects');
    cy.get('[aria-label="Resource listings"]').should('contain.text', 'Rust Service');
    cy.get('input[placeholder="Search by name or detail"]').type('Rust Service');
    cy.get('button[aria-label="Edit Rust Service"]').click();
    cy.get('[role="dialog"]').should('contain.text', 'Edit Project');
    cy.get('button[aria-label="Close form"]').click();
    cy.get('input[placeholder="Search by name or detail"]').clear();

    cy.contains('button', 'New project').click();
    cy.get('[role="dialog"]').within(() => {
      cy.contains('button', 'Edit as JSON').click();
      cy.contains('button', 'Validate and populate form').click();
      cy.get('[role="alert"]').should('exist');
      cy.get('textarea:visible').clear().type(JSON.stringify({
        title: 'Cypress Fixture Project',
        priority: 9,
        date: '2026',
        brief: 'Disposable browser test project',
        description: 'A project created and removed by the isolated Cypress suite.',
        image: '/projectImages/myPortfolio.png',
        deployed_url: '',
        github_url: 'https://github.com/GreenJ84',
        categories: ['Backend'],
        key_techs: ['Rust'],
      }), { parseSpecialCharSequences: false });
      cy.contains('button', 'Validate and populate form').click();
      cy.get('input[name="title"]').should('have.value', 'Cypress Fixture Project');
      cy.contains('button', /^Create$/).click();
    });
    cy.get('button[aria-label="Edit Cypress Fixture Project"]').should('exist');
    cy.get('button[aria-label="Edit Cypress Fixture Project"]').click();
    cy.get('[role="dialog"] input[name="title"]').clear().type('Cypress Fixture Project Edited');
    cy.get('[role="dialog"]').contains('button', /^Save$/).click();
    cy.get('button[aria-label="Edit Cypress Fixture Project Edited"]').should('exist');
    cy.on('window:confirm', () => true);
    cy.get('button[aria-label="Delete Cypress Fixture Project Edited"]').click();
    cy.get('button[aria-label="Edit Cypress Fixture Project Edited"]').should('not.exist');
  });
});
