import { loginFixtureOwner } from '../support/e2e';

describe('Owner education and work records on a disposable fixture', () => {
  beforeEach(loginFixtureOwner);

  it('creates, edits, and deletes education with month precision', () => {
    const title = 'Fixture Systems Degree';
    const updated = 'Fixture Security Degree';
    cy.visit('/admin/data/education');
    cy.contains('button', '+ New education').click();
    cy.get('[role="dialog"]').within(() => {
      cy.get('input[name="brief"]').type('Fixture Institute');
      cy.get('input[name="title"]').type(title);
      cy.get('input[name="start_month"]').type('2024-01');
      cy.get('input[name="end_month"]').type('2025-05');
      cy.contains('button', /^Create$/).click();
    });
    cy.get(`button[aria-label="Edit ${title}"]`).should('exist');
    cy.reload();
    cy.get(`button[aria-label="Edit ${title}"]`).click();
    cy.get('[role="dialog"]').within(() => {
      cy.get('input[name="title"]').clear().type(updated);
      cy.get('input[name="start_month"]').should('have.value', '2024-01');
      cy.get('input[name="end_month"]').should('have.value', '2025-05');
      cy.contains('button', /^Save$/).click();
    });
    cy.get(`button[aria-label="Edit ${updated}"]`).should('exist');
    cy.request('/api/education?type=all').its('body').should((items: { title: string; start_date: string; end_date?: string }[]) => {
      expect(items.find(item => item.title === updated)).to.include({ start_date: '2024-01-01', end_date: '2025-05-31' });
    });
    cy.on('window:confirm', () => true);
    cy.get(`button[aria-label="Delete ${updated}"]`).click();
    cy.get(`button[aria-label="Edit ${updated}"]`).should('not.exist');
    cy.reload();
    cy.get(`button[aria-label="Edit ${updated}"]`).should('not.exist');
    cy.request('/api/education?type=all').its('body').should((items: { title: string }[]) => {
      expect(items.some(item => item.title === updated)).to.eq(false);
    });
  });

  it('creates, edits, and deletes a work role with native month fields', () => {
    const title = 'Fixture Backend Engineer';
    const updated = 'Fixture Security Engineer';
    cy.visit('/admin/data/work');
    cy.contains('button', '+ New experience').click();
    cy.get('[role="dialog"]').within(() => {
      cy.get('input[name="brief"]').type('Fixture Systems');
      cy.get('input[name="title"]').type(title);
      cy.get('input[name="location"]').type('Remote');
      cy.get('input[type="month"]').first().type('2025-02');
      cy.get('input[type="month"]').last().type('2026-03');
      cy.contains('button', /^Create$/).click();
    });
    cy.get(`button[aria-label="Edit ${title} at Fixture Systems"]`).should('exist');
    cy.reload();
    cy.get(`button[aria-label="Edit ${title} at Fixture Systems"]`).click();
    cy.get('[role="dialog"]').within(() => {
      cy.get('input[name="title"]').clear().type(updated);
      cy.get('input[type="month"]').first().should('have.value', '2025-02');
      cy.get('input[type="month"]').last().should('have.value', '2026-03');
      cy.contains('button', /^Save$/).click();
    });
    cy.get(`button[aria-label="Edit ${updated} at Fixture Systems"]`).should('exist');
    cy.request('/api/work?type=primary').its('body').should((items: { title: string; start_date: string; end_date?: string }[]) => {
      expect(items.find(item => item.title === updated)).to.include({ start_date: '2025-02', end_date: '2026-03' });
    });
    cy.on('window:confirm', () => true);
    cy.get(`button[aria-label="Delete ${updated} at Fixture Systems"]`).click();
    cy.get(`button[aria-label="Edit ${updated} at Fixture Systems"]`).should('not.exist');
    cy.reload();
    cy.get(`button[aria-label="Edit ${updated} at Fixture Systems"]`).should('not.exist');
    cy.request('/api/work?type=primary').its('body').should((items: { title: string }[]) => {
      expect(items.some(item => item.title === updated)).to.eq(false);
    });
  });
});
