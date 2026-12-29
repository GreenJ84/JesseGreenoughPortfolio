import { visitWithTheme } from '../support/e2e';

describe('Portfolio content', () => {
  it('moves the featured project and expands its description', () => {
    cy.viewport(1365, 900);
    visitWithTheme('/');
    cy.get('[aria-roledescription="carousel"][aria-label="Featured projects"]').within(() => {
      cy.get('article[aria-current="true"]').should('contain.text', 'Rust Service');
    });
    cy.get('[aria-label="Choose featured project"] button').eq(1).click();
    cy.get('[aria-roledescription="carousel"][aria-label="Featured projects"]').within(() => {
      cy.get('article[aria-current="true"]').should('contain.text', 'TypeScript Platform');
      cy.get('article[aria-current="true"] button').contains('Show more').click();
      cy.get('article[aria-current="true"] button').contains('Show less').should('be.visible');
      cy.get('article[aria-current="true"] button').contains('Show less').click();
      cy.get('article[aria-current="true"] button').contains('Show more').should('exist');
    });
  });

  it('shows the skills scale and accessible meters', () => {
    visitWithTheme('/skills');
    cy.contains('Proficiency scale').should('be.visible');
    cy.get('meter[aria-label*="proficiency"]').should('have.length.at.least', 1);
    cy.get('meter[aria-label*="Rust proficiency"]').should('have.attr', 'max', '5');
  });

  it('shows professional context and the owner GitHub link', () => {
    visitWithTheme('/about');
    cy.contains('h2', 'See the code behind the work.').should('be.visible');
    cy.contains('a', 'Explore my GitHub').should('have.attr', 'rel').and('include', 'noopener');
    cy.contains('M.S. Cybersecurity').should('exist');
  });

  it('switches work groups without losing the primary list', () => {
    visitWithTheme('/work');
    cy.get('button[aria-pressed="true"]').contains('Work').should('exist');
    cy.get('#workList').should('contain.text', 'Backend Engineer');
    cy.contains('button', 'Internship / Volunteer').click();
    cy.contains('button', 'Internship / Volunteer').should('have.attr', 'aria-pressed', 'true');
    cy.get('#workList').should('exist');
    cy.contains('button', /^Work$/).click();
    cy.get('#workList').should('contain.text', 'Backend Engineer');
  });

  it('serves the seeded resume preview and PDF links', () => {
    visitWithTheme('/resumes');
    cy.get('img[alt="Preview of resume 1"]').should('be.visible').should(image => {
      expect((image[0] as HTMLImageElement).naturalWidth).to.be.greaterThan(0);
    });
    cy.contains('a', 'Open PDF').invoke('attr', 'href').then(href => {
      expect(href).to.match(/^\/api\/documents\//);
      cy.request({ url: href!, encoding: 'binary' }).then(response => {
        expect(response.status).to.eq(200);
        expect(response.headers['content-type']).to.include('application/pdf');
        expect(response.body).to.match(/^%PDF-/);
        expect(response.body).to.include('%%EOF');
      });
    });
    cy.contains('a', 'Download PDF').should('have.attr', 'download');
    cy.contains('a', 'Download PDF').invoke('attr', 'href').then(href => {
      cy.request({ url: href!, encoding: 'binary' }).then(response => {
        expect(response.status).to.eq(200);
        expect(response.headers['content-disposition']).to.include('attachment');
      });
    });
    cy.get('button[aria-label="Previous resume"]').should('be.disabled');
  });
});
