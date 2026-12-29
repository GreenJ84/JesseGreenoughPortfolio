import { loginFixtureOwner } from '../support/e2e';

describe('Owner skill visibility on a disposable fixture', () => {
  beforeEach(loginFixtureOwner);

  it('creates a hidden skill, publishes an edit, and removes it', () => {
    const title = 'Fixture Browser Skill';
    const updated = 'Fixture Published Skill';
    cy.visit('/admin/data/skills');
    cy.contains('button', '+ New skill').click();
    cy.get('[role="dialog"]').within(() => {
      cy.contains('label', 'Name*').find('input').type(title);
      cy.contains('label', 'Group*').find('select').select('languages');
      cy.contains('label', 'Rating (1 = have used, 5 = expert)*').find('input').clear().type('2');
      cy.contains('label', 'Display order*').find('input').clear().type('30');
      cy.contains('label', 'Visibility').find('select').select('false');
      cy.contains('button', /^Create$/).click();
    });
    cy.get(`button[aria-label="Edit ${title}"]`).should('contain.text', '2/5').and('contain.text', 'Hidden').and('contain.text', 'order 30');
    cy.reload();
    cy.get(`button[aria-label="Edit ${title}"]`).should('contain.text', 'order 30');
    cy.visit('/skills');
    cy.contains(title).should('not.exist');

    cy.visit('/admin/data/skills');
    cy.get(`button[aria-label="Edit ${title}"]`).click();
    cy.get('[role="dialog"]').within(() => {
      cy.contains('label', 'Name*').find('input').clear().type(updated);
      cy.contains('label', 'Rating (1 = have used, 5 = expert)*').find('input').clear().type('4');
      cy.contains('label', 'Icon*').find('select').select('TypeScript');
      cy.contains('label', 'Visibility').find('select').select('true');
      cy.contains('button', /^Save$/).click();
    });
    cy.get(`button[aria-label="Edit ${updated}"]`).should('contain.text', '4/5').and('contain.text', 'Visible').and('contain.text', 'order 30');
    cy.reload();
    cy.get(`button[aria-label="Edit ${updated}"]`).should('contain.text', 'order 30');
    cy.visit('/skills');
    cy.contains(updated).should('be.visible');

    cy.visit('/admin/data/skills');
    cy.on('window:confirm', () => true);
    cy.get(`button[aria-label="Delete ${updated}"]`).click();
    cy.get(`button[aria-label="Edit ${updated}"]`).should('not.exist');
    cy.reload();
    cy.get(`button[aria-label="Edit ${updated}"]`).should('not.exist');
    cy.visit('/skills');
    cy.contains(updated).should('not.exist');
  });
});
