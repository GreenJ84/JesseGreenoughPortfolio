import { visitWithTheme } from '../support/e2e';

describe('Searchable public filters', () => {
  it('combines and removes project category and technology filters', () => {
    visitWithTheme('/projects');
    cy.get('#projectsList > li').should('have.length', 3).and('contain.text', 'Rust Service');
    cy.get('button[aria-label="Search and filter"]').click();
    cy.get('[aria-label="Search filters"]').within(() => {
      cy.get('input[type="search"]').type('Back');
      cy.get('button[aria-label="Backend"]').click();
      cy.get('[aria-label="Selected filters"]').should('contain.text', 'Backend');
      cy.get('input[type="search"]').type('Rust');
      cy.get('button[aria-label="Rust"]').click();
      cy.get('[aria-label="Selected filters"]').should('contain.text', 'Rust');
    });
    cy.get('#projectsList > li').should('have.length', 1).and('contain.text', 'Rust Service');
    cy.get('[aria-label="Selected filters"] button[aria-label="Remove Category Backend"]').click();
    cy.get('[aria-label="Selected filters"]').should('not.contain.text', 'Backend');
    cy.get('#projectsList > li').should('have.length', 1).and('contain.text', 'Rust Service');
    cy.get('button[aria-label="Close filters"]').first().click();
    cy.get('[aria-label="Search filters"]').should('not.exist');
  });

  it('filters certifications by issuer and technology', () => {
    visitWithTheme('/education');
    cy.get('button[role="tab"]').contains('Certifications').click();
    cy.get('#certificationList > li').should('have.length', 2).and('contain.text', 'SecurityX');
    cy.get('button[aria-label="Search and filter"]').click();
    cy.get('[aria-label="Search filters"] input[type="search"]').type('Comp');
    cy.get('[aria-label="Search filters"] button[aria-label="CompTIA"]').click();
    cy.get('[aria-label="Selected filters"]').should('contain.text', 'CompTIA');
    cy.get('#certificationList > li').should('have.length', 1).and('contain.text', 'SecurityX');
    cy.get('[aria-label="Search filters"] input[type="search"]').type('Secur');
    cy.get('[aria-label="Search filters"] button[aria-label="Security"]').click();
    cy.get('#certificationList > li').should('have.length', 1).and('contain.text', 'SecurityX');
  });

  it('filters resumes and restores the selected list', () => {
    visitWithTheme('/resumes');
    cy.contains('Resume 1 of 2').should('be.visible');
    cy.get('button[aria-label="Search and filter"]').click();
    cy.get('[aria-label="Search filters"] input[type="search"]').type('Back');
    cy.get('[aria-label="Search filters"] button[aria-label="Backend"]').click();
    cy.get('[aria-label="Selected filters"]').should('contain.text', 'Backend');
    cy.get('#resume').should('be.visible');
    cy.contains('Resume 1 of 1').should('be.visible');
    cy.get('[aria-label="Search filters"] button[aria-pressed="true"]').should('not.exist');
    cy.contains('button', 'Selected (top 10)').click();
    cy.get('button[aria-pressed="true"]').contains('Selected (top 10)').should('exist');
    cy.get('[aria-label="Selected filters"]').should('not.exist');
    cy.contains('Resume 1 of 2').should('be.visible');
  });
});
