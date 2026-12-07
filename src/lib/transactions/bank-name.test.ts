import { describe, expect, test } from 'vitest';
import { bankNameSource, readableBankName } from './bank-name';

describe('readableBankName', () => {
  test.each([
    // A card purchase: the card, its date and the shouting go
    ['CARTE X1234 10/11 PHARMACIE DE LA FONTAINE ANNEMASSE', 'Pharmacie de la Fontaine Annemasse'],
    [
      'AVOIR CARTE X1234 13/10 MAGASINS EXEMPLE ÉLECTROMÉNAGER THONON REMBOURSEMENT',
      'Magasins Exemple Électroménager Thonon Remboursement',
    ],
    ['CARTE X1234 02/11 SUPERMARCHÉ EXEMPLE SAINT-JULIEN', 'Supermarché Exemple Saint-Julien'],
    // A direct debit: its due date and mandate reference go
    [
      'PRLV SEPA ÉLECTRICITÉ EXEMPLE DISTRIBUTION ÉCHÉANCE 10/2025 RUM EX000123',
      'Électricité Exemple Distribution',
    ],
    // A transfer received: who it is from
    [
      'VIR SEPA RECU /DE ALEX MUSTER /MOTIF VIREMENT COMPTE FRANCE /REF E2E-20251020-0001',
      'Alex Muster',
    ],
    // A cash withdrawal keeps saying so, without its date and card
    ['RETRAIT DAB 29/10 ANNEMASSE GARE X1234', 'Retrait DAB Annemasse Gare'],
    // A fee: the month it is for and its amount go
    [
      'COTISATION OFFRE COMPTE À COMPOSER 10/2025 FRAIS 15,00 €',
      'Cotisation Offre Compte à Composer',
    ],
  ])('cleans the bank text %j', (text, name) => {
    expect(readableBankName(text)).toBe(name);
  });

  test.each([
    ['Régie Exemple SA, Rue du Modèle 12, 1204 Genève', 'Régie Exemple SA'],
    ['Télécom Exemple SA, Case postale, 1000 Lausanne', 'Télécom Exemple SA'],
    ['Coop Exemple Carouge, 1227 Carouge GE', 'Coop Exemple Carouge'],
  ])('drops the postal address after a name: %j', (text, name) => {
    expect(readableBankName(text)).toBe(name);
  });

  test('keeps what comes before a "|" separated tail', () => {
    expect(
      readableBankName('Coop Exemple Carouge, 1227 Carouge GE | Paiement carte de débit | Carte'),
    ).toBe('Coop Exemple Carouge');
  });

  test.each([
    ['UBS Switzerland AG'],
    ['Smith, John'],
    ['Caisse d’Allocations Exemple'],
    ['Assurance Maladie Exemple'],
  ])('leaves a name already readable as it is: %j', (text) => {
    expect(readableBankName(text)).toBe(text);
  });

  test("capitalises particles and apostrophes the French way, and keeps a company's form", () => {
    expect(readableBankName("CAISSE D'ALLOCATIONS DU LÉMAN SA")).toBe(
      "Caisse d'Allocations du Léman SA",
    );
  });

  test('gives the text back when cleaning would leave nothing', () => {
    expect(readableBankName('CARTE X1234 10/11')).toBe('CARTE X1234 10/11');
    expect(readableBankName('')).toBe('');
  });
});

describe('bankNameSource', () => {
  test("reads the full description when the bank's name is it cut short (OFX keeps 32 characters)", () => {
    expect(
      bankNameSource(
        'CARTE X1234 10/11 PHARMACIE DE L',
        'CARTE X1234 10/11 PHARMACIE DE LA FONTAINE ANNEMASSE',
      ),
    ).toBe('CARTE X1234 10/11 PHARMACIE DE LA FONTAINE ANNEMASSE');
    expect(
      bankNameSource('RETRAIT DAB 29/10 ANNEMASSE GARE', 'RETRAIT DAB 29/10 ANNEMASSE GARE X1234'),
    ).toBe('RETRAIT DAB 29/10 ANNEMASSE GARE X1234');
  });

  test('keeps a complete counterparty name, even when the description starts with it', () => {
    expect(
      bankNameSource(
        'Coop Exemple Carouge, 1227 Carouge GE',
        'Coop Exemple Carouge, 1227 Carouge GE | Paiement carte de débit',
      ),
    ).toBe('Coop Exemple Carouge, 1227 Carouge GE');
    expect(bankNameSource('Alex Muster', 'Virement')).toBe('Alex Muster');
  });

  test('reads the description when there is no counterparty name', () => {
    expect(bankNameSource(null, 'Frais de tenue de compte')).toBe('Frais de tenue de compte');
  });
});
