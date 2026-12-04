import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { submit } from '@angular/forms/signals';
import { provideRouter } from '@angular/router';

import { PUBLIC_API_BASE_URL } from '../../../shop/core/commerce.models';
import { AdoptableCat } from '../../core/adoption.models';
import { AdoptionsPageComponent } from './adoptions-page.component';

const cats: AdoptableCat[] = [
  {
    id: 'cat-bianca',
    name: 'Bianca',
    sex: 'FEMALE',
    birthDate: '2024-03-10',
    shortDescription: 'Dulce, compañera y muy curiosa.',
    imageUrl: 'https://example.test/bianca.jpg',
    status: 'AVAILABLE',
  },
  {
    id: 'cat-orion',
    name: 'Orión',
    sex: 'MALE',
    birthDate: null,
    shortDescription: 'Tranquilo y cariñoso.',
    imageUrl: null,
    status: 'RESERVED',
  },
];

describe('AdoptionsPageComponent', () => {
  let fixture: ComponentFixture<AdoptionsPageComponent>;
  let component: AdoptionsPageComponent;
  let http: HttpTestingController;
  let prefersReducedMotion: boolean;

  beforeEach(() => {
    prefersReducedMotion = false;
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: prefersReducedMotion && query === '(prefers-reduced-motion: reduce)',
    }));
    TestBed.configureTestingModule({
      imports: [AdoptionsPageComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(AdoptionsPageComponent);
    component = fixture.componentInstance;
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.expectOne(`${PUBLIC_API_BASE_URL}/adoptions/cats`).flush(cats);
    fixture.detectChanges();
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
    sessionStorage.clear();
    fixture.destroy();
    vi.unstubAllGlobals();
  });

  it('takes visitors to the cats and opens the questionnaire only from an available cat card', () => {
    const goToCats = vi.spyOn(component, 'goToCats');
    const button = fixture.nativeElement.querySelector('.primary-cta') as HTMLButtonElement;

    expect(button.textContent).toContain('Ver michis en adopción');
    button.click();
    expect(goToCats).toHaveBeenCalledOnce();
    expect(fixture.nativeElement.querySelector('#adoption-form')).toBeNull();

    (fixture.nativeElement.querySelector('.cat-cta') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#adoption-form')).not.toBeNull();
  });

  it('presents indoor living as a preference outside the mandatory conditions', () => {
    const page = fixture.nativeElement as HTMLElement;
    expect(page.querySelector('.indoor-note')?.textContent).toContain(
      'El acceso a espacios exteriores protegidos no excluye la adopción.',
    );

    (page.querySelector('.cat-cta') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(page.querySelector('.adoption-intro')?.textContent).toContain('Preferimos hogares de interior');
    expect(page.querySelector('.adoption-intro .condition-list')?.textContent).not.toContain(
      'Preferimos hogares de interior',
    );

    component.currentStep.set(5);
    fixture.detectChanges();
    expect(page.querySelector('.form-step .indoor-inline')?.textContent).toContain(
      'espacios exteriores si están protegidos',
    );

    component.currentStep.set(6);
    fixture.detectChanges();
    const terms = page.querySelector('[aria-labelledby="adoption-terms-title"]');
    expect(terms?.textContent).toContain('Preferimos hogares de interior');
    expect(terms?.querySelector('.condition-list')?.textContent).toContain('Castración obligatoria');
    expect(terms?.querySelector('.condition-list')?.textContent).not.toContain(
      'Preferimos hogares de interior',
    );
    expect(page.textContent).not.toContain('exclusivamente indoor');
  });

  it('renders public cat cards with sex, calculated age and reserved state', () => {
    component.adoptableCats.set(cats);
    fixture.detectChanges();

    const cards = fixture.nativeElement.querySelectorAll('.cat-card');
    expect(cards).toHaveLength(2);
    expect(cards[0].textContent).toContain('Bianca');
    expect(cards[0].textContent).toContain('Hembra');
    expect(cards[1].textContent).toContain('Macho');
    expect(cards[1].textContent).toContain('Edad a confirmar');
    expect(cards[1].textContent).toContain('En proceso');
    expect(cards[1].querySelector('.cat-cta')).toBeNull();
    expect(component.catAgeLabel('2025-01-20', new Date(2025, 8, 20))).toBe('8 meses');
  });

  it('selects an available cat and allows changing it', () => {
    component.adoptableCats.set(cats);
    fixture.detectChanges();

    const selectButton = fixture.nativeElement.querySelector('.cat-cta') as HTMLButtonElement;
    selectButton.click();
    fixture.detectChanges();

    expect(component.selectedCat()?.id).toBe('cat-bianca');
    expect(fixture.nativeElement.querySelector('.selected-cat').textContent).toContain('Bianca');

    (fixture.nativeElement.querySelector('.selected-cat button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(component.selectedCat()).toBeNull();
    expect(fixture.nativeElement.querySelector('#adoption-form')).toBeNull();
  });

  it.each([
    { reducedMotion: false, behavior: 'smooth' },
    { reducedMotion: true, behavior: 'instant' },
  ])('focuses the questionnaire and returns to the selected card with $behavior scrolling', async ({
    reducedMotion,
    behavior,
  }) => {
    prefersReducedMotion = reducedMotion;
    component.adoptableCats.set([{ ...cats[1], status: 'AVAILABLE' }, cats[0]]);
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    const selectButton = page.querySelectorAll<HTMLButtonElement>('.cat-cta')[1];
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');
    const scroll = vi.fn();
    const originalScroll = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollIntoView');
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
      configurable: true,
      value: scroll,
    });
    try {
      selectButton.click();
      expect(page.querySelector('#questionnaire-title')).toBeNull();
      await fixture.whenStable();

      const title = page.querySelector('#questionnaire-title');
      expect(title?.getAttribute('tabindex')).toBe('-1');
      expect(document.activeElement).toBe(title);
      expect(focus).toHaveBeenLastCalledWith({ preventScroll: true });
      expect(scroll).toHaveBeenLastCalledWith({ behavior, block: 'center' });
      expect(scroll.mock.contexts.at(-1)).toBe(title);

      page.querySelector<HTMLButtonElement>('.selected-cat button')!.click();
      await fixture.whenStable();

      expect(page.querySelector('#questionnaire-title')).toBeNull();
      expect(document.activeElement).toBe(selectButton);
      expect(focus).toHaveBeenLastCalledWith({ preventScroll: true });
      expect(scroll).toHaveBeenLastCalledWith({ behavior, block: 'center' });
      expect(scroll.mock.contexts.at(-1)).toBe(selectButton);
    } finally {
      focus.mockRestore();
      if (originalScroll) {
        Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', originalScroll);
      } else {
        Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView');
      }
    }
  });

  it('returns focus to the listing heading if the selected card loses its button', async () => {
    const page = fixture.nativeElement as HTMLElement;
    page.querySelector<HTMLButtonElement>('.cat-cta')!.click();
    await fixture.whenStable();

    page.querySelector<HTMLButtonElement>('.selected-cat button')!.click();
    component.adoptableCats.set([
      { ...cats[0], status: 'RESERVED' },
      { ...cats[1], status: 'AVAILABLE' },
    ]);
    await fixture.whenStable();

    const title = page.querySelector('#cats-title');
    expect(title?.getAttribute('tabindex')).toBe('-1');
    expect(document.activeElement).toBe(title);
    expect(page.querySelectorAll('.cat-cta')).toHaveLength(1);
  });

  it('hides the questionnaire and disables the CTA while the collection is empty or fails', () => {
    component.adoptableCats.set([]);
    component.catsError.set(null);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.cats-state').textContent).toContain(
      'Por ahora no tenemos michis',
    );
    expect(fixture.nativeElement.querySelector('#adoption-form')).toBeNull();
    expect(fixture.nativeElement.querySelector('.primary-cta')).toBeNull();
    expect(fixture.nativeElement.querySelector('.hero-status').textContent).toContain(
      'Hoy no hay michis en adopción',
    );

    component.catsError.set('No pudimos cargar los michis.');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.cats-state--error')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('#adoption-form')).toBeNull();
  });

  it.each(['empty', 'reserved', 'loading', 'error'] as const)('blocks even a valid submission when availability is %s', async (state) => {
    fillValidForm();
    if (state === 'empty') component.adoptableCats.set([]);
    if (state === 'reserved') component.adoptableCats.set([cats[1]]);
    if (state === 'loading') component.catsLoading.set(true);
    if (state === 'error') component.catsError.set('Error');
    expect(component.canApply()).toBe(false);
    component.reviewing.set(true);
    await submit(component.form);
    http.expectNone(`${PUBLIC_API_BASE_URL}/adoptions/applications`);
    expect(component.submitted()).toBe(false);
    expect(component.submitError()).toContain('Elegí un michi disponible');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#adoption-form')).toBeNull();
  });

  it('blocks submission without a selection even when a cat is available', async () => {
    fillValidForm();
    component.changeCat();
    component.reviewing.set(true);
    await submit(component.form);

    http.expectNone(`${PUBLIC_API_BASE_URL}/adoptions/applications`);
    expect(component.submitted()).toBe(false);
  });

  it('blocks submission if the selected cat is no longer available', async () => {
    fillValidForm();
    component.selectCat(cats[0]);
    component.adoptableCats.set([{ ...cats[0], status: 'RESERVED' }, { ...cats[0], id: 'another-cat' }]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#adoption-form')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('El michi que elegiste ya no está disponible');
    component.reviewing.set(true);
    await submit(component.form);
    http.expectNone(`${PUBLIC_API_BASE_URL}/adoptions/applications`);
    expect(component.submitted()).toBe(false);
  });

  it('refreshes availability if the server rejects the chosen cat as unavailable', async () => {
    fillValidForm();
    component.reviewing.set(true);
    const send = submit(component.form);
    await fixture.whenStable();
    http.expectOne(`${PUBLIC_API_BASE_URL}/adoptions/applications`).flush(
      { code: 'ADOPTABLE_CAT_UNAVAILABLE' },
      { status: 409, statusText: 'Conflict' },
    );
    await send;
    http.expectOne(`${PUBLIC_API_BASE_URL}/adoptions/cats`).flush([cats[1]]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#adoption-form')).toBeNull();
    expect(component.form.applicant.fullName().value()).toContain('Ana');
    expect(component.submitted()).toBe(false);
  });

  it('shows stable skeleton cards while loading', () => {
    component.catsLoading.set(true);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.cat-card--skeleton')).toHaveLength(3);
    expect(fixture.nativeElement.querySelector('.cats-grid').getAttribute('aria-busy')).toBe(
      'true',
    );
  });

  it('shows a specific age error after attempting to continue and accepts 18', () => {
    fillValidForm();
    const age = fixture.nativeElement.querySelector('#adoption-age') as HTMLInputElement;
    age.value = '17';
    age.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#adoption-age-error')).toBeNull();
    component.nextStep();
    fixture.detectChanges();
    expect(component.currentStep()).toBe(1);
    expect(fixture.nativeElement.querySelector('#adoption-age-error').textContent).toContain('persona adulta');
    age.value = '18';
    age.dispatchEvent(new Event('input'));
    component.nextStep();
    expect(component.currentStep()).toBe(2);
  });

  it('binds radio choices and activates the relevant questions for each species', () => {
    fillValidForm();
    component.currentStep.set(2);
    fixture.detectChanges();
    const yes = fixture.nativeElement.querySelector('#adoption-hasOtherPets input[value=yes]') as HTMLInputElement;
    yes.click();
    fixture.detectChanges();
    expect(answer('hasOtherPets').value()).toBe('yes');
    const species = fixture.nativeElement.querySelectorAll('#adoption-petSpecies input');
    species[1].click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#adoption-dogVaccination')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('#adoption-catVaccination')).toBeNull();
    species[0].click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#adoption-catVaccination')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('#adoption-petsFivFelvTestStatus')).not.toBeNull();
    expect(answer('regularVetName').invalid()).toBe(false);
    answer('hasRegularVet').value.set('yes');
    expect(answer('regularVetName').invalid()).toBe(true);
    answer('hasOtherPets').value.set('no');
    expect(answer('regularVetName').invalid()).toBe(false);
  });

  it('preserves active answers when navigating and validates rental and children details conditionally', () => {
    fillValidForm();
    component.nextStep();
    answer('housingType').value.set('rented');
    answer('hasChildren').value.set('yes');
    component.nextStep();
    expect(component.currentStep()).toBe(2);
    expect(answer('rentalAllowsPets').invalid()).toBe(true);
    expect(answer('childrenAges').invalid()).toBe(true);
    answer('rentalAllowsPets').value.set('unknown');
    answer('childrenAges').value.set('8 y 12 años');
    component.nextStep();
    expect(component.currentStep()).toBe(3);
    component.previousStep();
    expect(answer('childrenAges').value()).toBe('8 y 12 años');
    answer('hasChildren').value.set('no');
    answer('housingType').value.set('owned');
    expect(answer('childrenAges').valid()).toBe(true);
  });

  it('validates exterior details and keeps the none checkbox exclusive', () => {
    fillValidForm();
    component.currentStep.set(5);
    answer('exteriorAccess').value.set('free');
    expect(answer('exteriorSafetyContext').invalid()).toBe(true);
    answer('exteriorSafetyContext').value.set('Patio abierto.');
    component.toggleOption('homeSpaces', 'none', true);
    expect(answer('homeSpaces').value()).toEqual(['none']);
    component.toggleOption('homeSpaces', 'balcony', true);
    expect(answer('homeSpaces').value()).toEqual(['balcony']);
    component.nextStep();
    expect(component.currentStep()).toBe(6);
    expect(component.flaggedQuestions().map(({ key }) => key)).toContain('exteriorAccess');
  });

  it('requires all three acknowledgements before opening review', () => {
    fillValidForm();
    component.currentStep.set(6);
    for (const key of ['acceptsTerms', 'acceptsLongTerm', 'attestsAccuracy']) {
      answer(key).value.set('');
      component.nextStep();
      expect(component.reviewing()).toBe(false);
      answer(key).value.set('yes');
    }
    component.nextStep();
    expect(component.reviewing()).toBe(true);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.review-grid article')).toHaveLength(6);
  });

  it('posts the active answers with the chosen cat and blocks a concurrent submission', async () => {
    fillValidForm();
    component.selectCat(cats[0]);
    component.reviewing.set(true);
    answer('petSpecies').value.set(['cat']);
    answer('rentalAllowsPets').value.set('yes');
    answer('exteriorSafetyContext').value.set('No está activo.');
    const done = submit(component.form);
    const duplicate = submit(component.form);
    await fixture.whenStable();
    const request = http.expectOne(`${PUBLIC_API_BASE_URL}/adoptions/applications`);
    expect(request.request.body.applicant).toEqual({
      fullName: 'Ana Pérez', email: 'ana@example.com', phone: '+54 249 4000000',
    });
    expect(request.request.body.adoptableCatId).toBe('cat-bianca');
    expect(request.request.body.answers).toMatchObject({ age: '31', acceptsTerms: 'yes' });
    expect(Object.keys(request.request.body.answers)).not.toContain('petSpecies');
    expect(Object.keys(request.request.body.answers)).not.toContain('rentalAllowsPets');
    expect(Object.keys(request.request.body.answers)).not.toContain('exteriorSafetyContext');
    expect(JSON.stringify(localStorage)).not.toContain('Ana');
    expect(JSON.stringify(sessionStorage)).not.toContain('Ana');
    request.flush({ success: true });
    await Promise.all([done, duplicate]);
    expect(component.submitted()).toBe(true);
    expect(component.form.applicant.fullName().value()).toBe('');
  });

  it('retains answers and reuses the submission ID after a delivery failure', async () => {
    fillValidForm();
    component.reviewing.set(true);
    const first = submit(component.form);
    await fixture.whenStable();
    const request = http.expectOne(`${PUBLIC_API_BASE_URL}/adoptions/applications`);
    const id = request.request.body.submissionId;
    request.flush({}, { status: 503, statusText: 'Unavailable' });
    await first;
    expect(component.reviewing()).toBe(true);
    expect(component.submitError()).toContain('Tus respuestas siguen en pantalla');
    const retry = submit(component.form);
    await fixture.whenStable();
    const repeated = http.expectOne(`${PUBLIC_API_BASE_URL}/adoptions/applications`);
    expect(repeated.request.body.submissionId).toBe(id);
    repeated.flush({ success: true });
    await retry;
  });

  function answer(key: string) {
    return component.form.answers[key]();
  }

  function fillValidForm(): void {
    component.selectCat(cats[0]);
    component.form().value.set({
      applicant: { fullName: ' Ana Pérez ', email: 'ANA@EXAMPLE.COM', phone: ' +54 249 4000000 ' },
      answers: {
        ...component.form.answers().value(),
        age: '31',
        locality: 'Tandil',
        neighborhood: 'Centro',
        primaryCaregiver: 'me',
        household: 'alone',
        hasChildren: 'no',
        householdAgrees: 'yes',
        housingType: 'owned',
        timeAlone: '4to8',
        hasOtherPets: 'no',
        moving: 'yes',
        travelCaregiver: 'Una persona de confianza.',
        willingToSupportAdaptation: 'yes',
        adaptationResponse: 'Daría tiempo para que se adapte.',
        adaptationSpace: 'yes',
        occupation: 'Estudiante',
        canCoverRoutineCare: 'yes',
        canCoverVetEmergency: 'yes',
        foodPlan: 'Comida indicada por su veterinaria.',
        commitsVetChecks: 'yes',
        commitsVaccination: 'yes',
        commitsFivFelv: 'yes',
        hadPets: 'no',
        hadRehomingOrLoss: 'no',
        dwelling: 'house',
        homeSpaces: ['windows'],
        exteriorAccess: 'no',
        homeSafetyStatus: 'protected',
        willSendSafetyEvidence: 'yes',
        acceptsMandatoryNeutering: 'yes',
        commitsNeuteringProof: 'yes',
        acceptsFollowUp: 'yes',
        adoptionMotivation: 'Puedo acompañarlo a largo plazo.',
        catMotivation: 'Quiero darle un hogar.',
        futureChanges: 'Lo incluiría siempre en mis planes.',
        acceptsTerms: 'yes',
        acceptsLongTerm: 'yes',
        attestsAccuracy: 'yes',
      },
      website: '',
    });
    fixture.detectChanges();
  }
});
