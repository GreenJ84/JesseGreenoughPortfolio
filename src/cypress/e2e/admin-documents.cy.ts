import { loginFixtureOwner } from '../support/e2e';

const fixturePdfId = '11111111-1111-4111-8111-111111111111';

describe('Owner credential and resume records on a disposable fixture', () => {
  beforeEach(loginFixtureOwner);

  it('creates, edits, and deletes a certification linked to a PDF', () => {
    const title = 'Fixture Security Credential';
    const updated = 'Fixture Advanced Credential';
    cy.visit('/admin/data/certifications');
    cy.contains('button', '+ New certification').click();
    cy.get('[role="dialog"]').within(() => {
      cy.get('input[name="title"]').type(title);
      cy.get('input[name="brief"]').type('Fixture Issuer');
      cy.get('input[type="date"]').type('2026-04-15');
      cy.get('textarea[name="description"]').type('Synthetic browser test credential');
      cy.contains('label', 'Choose an uploaded PDF').find('select').select(fixturePdfId);
      cy.contains('button', /^Create$/).click();
    });
    cy.get(`button[aria-label="Edit ${title}"]`).should('exist');
    cy.reload();
    cy.get(`button[aria-label="Edit ${title}"]`).click();
    cy.get('[role="dialog"]').within(() => {
      cy.get('input[name="title"]').clear().type(updated);
      cy.get('input[type="date"]').clear().type('2026-06-20');
      cy.contains('label', 'Choose an uploaded PDF').find('select').should('have.value', fixturePdfId);
      cy.contains('button', /^Save$/).click();
    });
    cy.get(`button[aria-label="Edit ${updated}"]`).should('exist');
    cy.request('/api/certifications?type=all').its('body').should((items: { title: string; date: string; document?: string }[]) => {
      expect(items.find(item => item.title === updated)).to.include({ date: '2026-06-20', document: fixturePdfId });
    });
    cy.on('window:confirm', () => true);
    cy.get(`button[aria-label="Delete ${updated}"]`).click();
    cy.reload();
    cy.get(`button[aria-label="Edit ${updated}"]`).should('not.exist');
    cy.request('/api/certifications?type=all').its('body').should((items: { title: string }[]) => {
      expect(items.some(item => item.title === updated)).to.eq(false);
    });
  });

  it('creates, edits, and deletes a categorized resume using the seeded PDF', () => {
    const title = 'Fixture Platform Resume';
    const updated = 'Fixture Security Resume';
    cy.visit('/admin/data/resumes');
    cy.contains('button', '+ New resume').click();
    cy.get('[role="dialog"]').within(() => {
      cy.contains('label', 'Title*').find('input').type(title);
      cy.contains('label', 'Summary').find('textarea').type('Synthetic platform resume');
      cy.contains('label', 'Choose an uploaded PDF').find('select').select(fixturePdfId);
      cy.contains('label', 'Add categories').find('input').type('Fixture Backend');
      cy.contains('button', 'Add value').click();
      cy.contains('button', /^Create$/).click();
    });
    cy.get(`button[aria-label="Edit ${title}"]`).should('exist');
    cy.reload();
    cy.get(`button[aria-label="Edit ${title}"]`).click();
    cy.get('[role="dialog"]').within(() => {
      cy.contains('label', 'Title*').find('input').clear().type(updated);
      cy.contains('label', 'Choose an uploaded PDF').find('select').should('have.value', fixturePdfId);
      cy.contains('button', /^Save$/).click();
    });
    cy.get(`button[aria-label="Edit ${updated}"]`).should('exist');
    cy.request('/api/resumes?type=category&filter=Fixture%20Backend').its('body').should((items: { title: string; document: string; categories: string[] }[]) => {
      expect(items.find(item => item.title === updated)).to.include({ document: fixturePdfId }).and.have.property('categories').that.includes('Fixture Backend');
    });
    cy.on('window:confirm', () => true);
    cy.get(`button[aria-label="Delete ${updated}"]`).click();
    cy.reload();
    cy.get(`button[aria-label="Edit ${updated}"]`).should('not.exist');
    cy.request('/api/resumes?type=all').its('body').should((items: { title: string }[]) => {
      expect(items.some(item => item.title === updated)).to.eq(false);
    });
  });
});
