import { HttpErrorResponse } from '@angular/common/http';
import {
  AfterRenderRef,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  OnInit,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';
import {
  Field,
  FormField,
  FormRoot,
  email,
  form,
  maxLength,
  required,
  schema,
  validate,
} from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { AdoptableCatsComponent } from '../../components/adoptable-cats/adoptable-cats.component';
import { AppFooterComponent } from '../../../shared/components/app-footer/app-footer.component';
import { AppHeaderComponent } from '../../../shared/components/app-header/app-header.component';
import { BottomNavigationComponent } from '../../../shared/components/bottom-navigation/bottom-navigation.component';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { RevealOnScrollDirective } from '../../../shared/directives/reveal-on-scroll.directive';
import { ADOPTION_CONFIG } from '../../core/adoption.config';
import { AdoptionApiService } from '../../core/adoption-api.service';
import {
  adoptableCatAgeLabel,
  adoptableCatSexLabel,
} from '../../core/adoption-display.utils';
import {
  AdoptableCat,
  AdoptionApplicationV2,
} from '../../core/adoption.models';

import {
  ADOPTION_QUESTIONS,
  ADOPTION_STEP_LABELS,
  ADOPTION_STEPS,
  ADOPTION_TERMS_VERSION,
  AdoptionAnswers,
  AdoptionQuestion,
  answerError,
  answerLabel,
  collectAnswers,
} from '../../core/adoption-questionnaire';
import { adoptionConditions, adoptionHousingPreference } from './adoption-conditions';

interface AdoptionFormModel {
  applicant: AdoptionApplicationV2['applicant'];
  answers: AdoptionAnswers;
  website: string;
}

function initialAdoptionModel(): AdoptionFormModel {
  return {
    applicant: { fullName: '', email: '', phone: '' },
    answers: Object.fromEntries(
      ADOPTION_QUESTIONS.map((question) => [question.key, question.kind === 'multiple' ? [] : '']),
    ),
    website: '',
  };
}

const adoptionSchema = schema<AdoptionFormModel>((p) => {
  required(p.applicant.fullName);
  maxLength(p.applicant.fullName, 100);
  validate(p.applicant.fullName, ({ value }) =>
    value().trim().length < 2 ? { kind: 'name', message: 'Ingresá tu nombre y apellido.' } : undefined,
  );

  required(p.applicant.email);
  email(p.applicant.email);
  maxLength(p.applicant.email, 160);

  required(p.applicant.phone);
  validate(p.applicant.phone, ({ value }) =>
    !/^(?=(?:\D*\d){6})[0-9 +()\-]{6,40}$/.test(value().trim())
      ? { kind: 'phone', message: 'Ingresá un teléfono válido.' }
      : undefined,
  );

  for (const question of ADOPTION_QUESTIONS) {
    validate(p.answers[question.key], ({ value, valueOf }) => {
      if (question.when && !question.when(valueOf(p.answers))) return undefined;
      const message = answerError(question, value());
      return message ? { kind: 'answer', message } : undefined;
    });
  }
});

@Component({
  selector: 'app-adoptions-page',
  imports: [
    FormField,
    FormRoot,
    AppHeaderComponent,
    AppFooterComponent,
    BottomNavigationComponent,
    IconComponent,
    AdoptableCatsComponent,
    RevealOnScrollDirective,
  ],
  templateUrl: './adoptions-page.component.html',
  styleUrls: ['./adoptions-page.component.css', './adoptions-hero.css', './adoptions-motion.css'],
})
export class AdoptionsPageComponent implements OnInit {
  private readonly api = inject(AdoptionApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);
  private pendingCatFocus?: AfterRenderRef;

  readonly config = ADOPTION_CONFIG;
  readonly currentStep = signal(1);
  readonly reviewing = signal(false);
  readonly submitting = signal(false);
  readonly submitted = signal(false);
  readonly submitError = signal<string | null>(null);
  readonly adoptableCats = signal<AdoptableCat[]>([]);
  readonly catsLoading = signal(true);
  readonly catsError = signal<string | null>(null);
  readonly selectedCat = signal<AdoptableCat | null>(null);
  readonly canApply = computed(() =>
    !this.catsLoading() && !this.catsError() && this.adoptableCats().some((cat) => cat.status === 'AVAILABLE'),
  );
  readonly availableCatsCount = computed(
    () => this.adoptableCats().filter((cat) => cat.status === 'AVAILABLE').length,
  );

  readonly availableSelectedCat = computed(() => {
    const selected = this.selectedCat();
    if (!selected || !this.canApply()) return null;
    return this.adoptableCats().find((cat) => cat.id === selected.id && cat.status === 'AVAILABLE') ?? null;
  });

  private readonly model = signal<AdoptionFormModel>(initialAdoptionModel());
  readonly form = form(this.model, adoptionSchema, {
    submission: {
      action: async () => {
        if (this.submitting() || this.submitted()) return;
        if (!this.reviewing()) {
          this.nextStep();
          return;
        }
        const selected = this.availableSelectedCat();
        if (!selected) {
          this.submitError.set('Elegí un michi disponible para enviar la solicitud.');
          return;
        }
        this.submitting.set(true);
        this.submitError.set(null);
        try {
          await firstValueFrom(this.api.submit(this.toRequest(selected.id)));
          this.form().reset(initialAdoptionModel());
          this.attemptedSteps.set([]);
          this.lastSubmission = undefined;
          this.currentStep.set(1);
          this.reviewing.set(false);
          this.submitted.set(true);
          this.scrollToQuestionnaire();
        } catch (error) {
          if (error instanceof HttpErrorResponse &&
              (error.error?.code === 'ADOPTABLE_CAT_UNAVAILABLE' || error.error?.code === 'ADOPTABLE_CAT_NOT_FOUND')) {
            this.loadAdoptableCats();
            this.scrollToCats();
            return;
          }
          this.submitError.set(
            'No pudimos enviar tu solicitud en este momento. Tus respuestas siguen en pantalla para que puedas volver a intentar.',
          );
        } finally {
          this.submitting.set(false);
        }
      },
      onInvalid: () => {
        if (!this.reviewing()) {
          this.nextStep();
          return;
        }
        for (let step = 1; step <= this.steps.length; step++) {
          const invalid = this.firstInvalid(step);
          if (!invalid) continue;
          this.currentStep.set(step);
          this.reviewing.set(false);
          this.markAttempted(step);
          this.focusQuestion(invalid);
          return;
        }
      },
    },
  });

  ngOnInit(): void {
    this.loadAdoptableCats();
  }

  loadAdoptableCats(): void {
    this.catsLoading.set(true);
    this.catsError.set(null);
    this.api
      .getAdoptableCats()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (cats) => {
          this.adoptableCats.set(
            cats.filter((cat) => cat.status === 'AVAILABLE' || cat.status === 'RESERVED'),
          );
          this.catsLoading.set(false);
        },
        error: () => {
          this.adoptableCats.set([]);
          this.catsLoading.set(false);
          this.catsError.set(
            'No pudimos cargar los michis en este momento. Reintentá para consultar la disponibilidad antes de completar el cuestionario.',
          );
        },
      });
  }

  selectCat(cat: AdoptableCat): void {
    if (this.submitting() || !this.canApply()) return;
    const available = this.adoptableCats().find((item) => item.id === cat.id && item.status === 'AVAILABLE');
    if (!available) return;
    if (this.selectedCat()?.id !== available.id) this.clearCatAnswer();
    this.selectedCat.set(available);
    this.submitted.set(false);
    this.focusCatDestination(() => this.host.querySelector<HTMLElement>('#questionnaire-title'));
  }

  changeCat(): void {
    if (this.submitting()) return;
    const catId = this.selectedCat()?.id;
    this.clearCatAnswer();
    this.selectedCat.set(null);
    this.focusCatDestination(() => {
      const buttons = this.host.querySelectorAll<HTMLButtonElement>('button[data-cat-id]');
      return (
        Array.from(buttons).find((button) => button.dataset['catId'] === catId) ??
        this.host.querySelector<HTMLElement>('#cats-title')
      );
    });
  }

  private clearCatAnswer(): void {
    this.form.answers['catMotivation']().reset('');
    this.reviewing.set(false);
    this.submitError.set(null);
  }

  goToCats(): void {
    this.scrollToCats();
  }

  catSexLabel(sex: AdoptableCat['sex']): string {
    return adoptableCatSexLabel(sex);
  }

  catAgeLabel(birthDate: string | null, now = new Date()): string {
    return adoptableCatAgeLabel(birthDate, now);
  }

  readonly steps = ADOPTION_STEPS;
  readonly stepLabels = ADOPTION_STEP_LABELS;
  readonly stepIcons = ['document', 'home', 'spark', 'stethoscope', 'shield', 'heart'] as const;
  readonly conditions = adoptionConditions;
  readonly housingPreference = adoptionHousingPreference;
  readonly activeQuestions = computed(() => {
    const answers = this.model().answers;
    return this.steps.map((step) => step.filter((question) => !question.when || question.when(answers)));
  });
  readonly flaggedQuestions = computed(() => {
    const answers = collectAnswers(this.model().answers);
    return ADOPTION_QUESTIONS.filter((question) => question.flag?.includes(String(answers[question.key])));
  });
  private readonly attemptedSteps = signal<readonly number[]>([]);
  private lastSubmission?: { fingerprint: string; id: string };

  showError(field: Field<unknown>): boolean {
    const state = field();
    return state.invalid() &&
      (state.touched() || this.attemptedSteps().includes(this.currentStep()));
  }

  questionLabel(question: AdoptionQuestion): string {
    const cat = this.selectedCat();
    return question.key === 'catMotivation' && cat
      ? `¿Qué te llevó a elegir particularmente a ${cat.name}?`
      : question.label;
  }

  answerText(question: AdoptionQuestion): string {
    const answer = this.model().answers[question.key];
    return answer?.length ? answerLabel(question, answer) : 'Sin responder';
  }

  textField(key: string): Field<string> {
    return this.form.answers[key] as Field<string>;
  }

  isSelected(key: string, option: string): boolean {
    const answer = this.model().answers[key];
    return Array.isArray(answer) && answer.includes(option);
  }

  toggleOption(key: string, option: string, checked: boolean): void {
    const field = this.form.answers[key]();
    const current = field.value();
    const selected = Array.isArray(current) ? current : [];
    const allowed = option === 'none' ? [] : selected.filter((entry) => entry !== 'none');
    field.value.set(checked ? [...allowed, option] : selected.filter((entry) => entry !== option));
    field.markAsTouched();
  }

  toggleAcceptance(key: string, checked: boolean): void {
    const field = this.form.answers[key]();
    field.value.set(checked ? 'yes' : '');
    field.markAsTouched();
  }

  nextStep(): void {
    const step = this.currentStep();
    const invalid = this.firstInvalid(step);
    if (invalid) {
      this.markAttempted(step);
      this.focusQuestion(invalid);
      return;
    }

    this.submitError.set(null);
    if (step === this.steps.length) {
      this.reviewing.set(true);
    } else {
      this.currentStep.set(step + 1);
    }
    this.focusHeading();
  }

  previousStep(): void {
    this.submitError.set(null);
    if (this.reviewing()) {
      this.reviewing.set(false);
    } else if (this.currentStep() > 1) {
      this.currentStep.update((step) => step - 1);
    }
    this.focusHeading();
  }

  editStep(step: number): void {
    this.currentStep.set(step);
    this.reviewing.set(false);
    this.focusHeading();
  }

  startAnother(): void {
    this.submitted.set(false);
    this.selectedCat.set(null);
    this.currentStep.set(1);
    this.scrollToCats();
  }

  private firstInvalid(step: number): string | undefined {
    if (step === 1) {
      const contact = this.form.applicant;
      if (contact.fullName().invalid()) return 'full-name';
      if (contact.email().invalid()) return 'applicant-email';
      if (contact.phone().invalid()) return 'applicant-phone';
    }
    const invalid = this.activeQuestions()[step - 1].find(({ key }) => this.form.answers[key]().invalid());
    return invalid && `adoption-${invalid.key}`;
  }

  private markAttempted(step: number): void {
    this.attemptedSteps.update((steps) => steps.includes(step) ? steps : [...steps, step]);
  }

  private focusQuestion(id: string): void {
    requestAnimationFrame(() => {
      const target = document.getElementById(id);
      (target?.matches('fieldset') ? target.querySelector('input') : target)?.focus();
    });
  }

  private focusHeading(): void {
    this.focusQuestion(this.reviewing() ? 'review-title' : 'adoption-step-title');
  }

  private focusCatDestination(resolveTarget: () => HTMLElement | null): void {
    this.pendingCatFocus?.destroy();
    this.pendingCatFocus = afterNextRender(
      {
        write: () => {
          this.pendingCatFocus = undefined;
          const target = resolveTarget();
          if (!target) return;

          const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
          target.focus({ preventScroll: true });
          target.scrollIntoView?.({ behavior: reducedMotion ? 'instant' : 'smooth', block: 'center' });
        },
      },
      { injector: this.injector },
    );
  }

  private toRequest(adoptableCatId: string): AdoptionApplicationV2 {
    const { applicant, answers, website } = this.model();
    const payload = {
      conditionsVersion: ADOPTION_TERMS_VERSION,
      adoptableCatId,
      applicant: {
        fullName: applicant.fullName.trim().replace(/\s+/g, ' '),
        email: applicant.email.trim().toLowerCase(),
        phone: applicant.phone.trim().replace(/\s+/g, ' '),
      },
      answers: collectAnswers(answers),
      website,
    };
    const fingerprint = JSON.stringify(payload);
    if (this.lastSubmission?.fingerprint !== fingerprint) {
      this.lastSubmission = { fingerprint, id: crypto.randomUUID() };
    }
    return { ...payload, submissionId: this.lastSubmission.id };
  }

  private scrollToQuestionnaire(): void {
    queueMicrotask(() => {
      const questionnaire = document.getElementById('cuestionario');
      if (typeof questionnaire?.scrollIntoView === 'function') {
        questionnaire.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  }

  private scrollToCats(): void {
    queueMicrotask(() => {
      const cats = document.getElementById('michis-en-adopcion');
      if (typeof cats?.scrollIntoView === 'function') {
        cats.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  }
}
