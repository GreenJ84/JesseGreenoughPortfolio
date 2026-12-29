import { visitWithTheme } from '../support/e2e';

const routes = [
  ['/', /Hi, I’m Jesse Greenough/],
  ['/about', /Rust backend engineering/],
  ['/skills', /Skills & tools/],
  ['/projects', /Selected projects/],
  ['/education', /Education & credentials/],
  ['/work', /Professional Experience/],
  ['/resumes', /Resumes/],
] as const;

describe('Portfolio navigation', () => {
  for (const width of [390, 768, 1365]) {
    for (const [route, heading] of routes) {
      it(`renders ${route} at ${width}px without horizontal overflow`, () => {
        cy.viewport(width, 844);
        visitWithTheme(route);
        cy.get('main').first().should('be.visible');
        cy.contains('h1', heading).should('be.visible');
        cy.document().then(doc => {
          expect(doc.documentElement.scrollWidth).to.be.at.most(doc.documentElement.clientWidth + 1);
        });
      });
    }
  }

  it('opens mobile navigation and reaches a route', () => {
    cy.viewport(390, 844);
    visitWithTheme('/');
    cy.get('button[aria-label="Open menu"]').click();
    cy.get('button[aria-label="Close menu"]').should('have.attr', 'aria-expanded', 'true');
    cy.get('nav[aria-label="Primary navigation"] a[href="/about"]').click();
    cy.location('pathname').should('eq', '/about');
    cy.get('button[aria-label="Open menu"]').should('exist');
  });

  it('persists the chosen theme across navigation', () => {
    visitWithTheme('/about', 'light');
    cy.get('input[aria-label="Use dark theme"]').click({ force: true });
    cy.get('body').should('have.attr', 'data-theme', 'dark');
    cy.get('nav[aria-label="Primary navigation"] a[href="/skills"]').click();
    cy.get('body').should('have.attr', 'data-theme', 'dark');
  });

  it('opens the contact dialog, focuses the form, and closes with Escape', () => {
    visitWithTheme('/');
    cy.contains('button', 'Contact').first().click();
    cy.get('[role="dialog"][aria-modal="true"]').should('be.visible');
    cy.get('#senderName').should('be.focused');
    cy.get('[role="dialog"]').type('{esc}');
    cy.get('[role="dialog"]').should('not.exist');
  });
});
