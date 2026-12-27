import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { routes } from '../../app.routes';
import { AuthService } from '../../core/auth';
import en from '../../i18n/en.json';

describe('account pages', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;

  beforeEach(async () => {
    document.cookie = 'XSRF-TOKEN=test';
    TestBed.configureTestingModule({
      imports: [TranslocoTestingModule.forRoot({ langs: { en }, translocoConfig: { availableLangs: ['en'], defaultLang: 'en' }, preloadLangs: true })],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter(routes)],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => http.verify());

  const page = () => harness.routeNativeElement as HTMLElement;

  async function settle() {
    await new Promise((resolve) => setTimeout(resolve));
    await harness.fixture.whenStable();
  }

  async function fill(values: Record<string, string>) {
    for (const [autocomplete, value] of Object.entries(values)) {
      const input = page().querySelector<HTMLInputElement>(`input[autocomplete="${autocomplete}"]`)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    }
    page().querySelector('form')!.dispatchEvent(new Event('submit'));
    await settle();
  }

  it('shows what is missing and sends nothing', async () => {
    await harness.navigateByUrl('/register');
    await fill({ name: 'Asha', email: 'nope', 'new-password': 'short' });
    expect(page().textContent).toContain(en.fieldErrors.email);
    expect(page().textContent).toContain(en.fieldErrors.minlength);
    const email = page().querySelector('input[autocomplete="email"]')!;
    expect(email.getAttribute('aria-invalid')).toBe('true');
    expect(page().querySelector(`#${email.getAttribute('aria-describedby')}`)?.textContent).toContain(en.fieldErrors.email);
  });

  it('asks only for the code after registering', async () => {
    await harness.navigateByUrl('/register');
    await fill({ name: 'Asha', email: 'asha@example.test', 'new-password': 'a long enough password' });
    http.expectOne('/api/auth/register').flush(null);
    await settle();
    expect(page().textContent).toContain('asha@example.test');
    expect(page().querySelectorAll('input').length).toBe(1);
  });

  it('explains a wrong login', async () => {
    await harness.navigateByUrl('/login');
    await fill({ username: 'asha@example.test', 'current-password': 'wrong' });
    http.expectOne('/api/auth/login').flush({ code: 'WRONG_LOGIN' }, { status: 401, statusText: 'Unauthorized' });
    await settle();
    expect(page().querySelector('[role="alert"]')?.textContent).toContain(en.problems.WRONG_LOGIN);
  });

  it('sends a new code when the email is not confirmed yet', async () => {
    await harness.navigateByUrl('/login');
    await fill({ username: 'asha@example.test', 'current-password': 'a long enough password' });
    http.expectOne('/api/auth/login').flush({ code: 'EMAIL_NOT_VERIFIED' }, { status: 403, statusText: 'Forbidden' });
    await settle();
    http.expectOne('/api/auth/resend-code').flush(null);
    await settle();
    expect(page().textContent).toContain(en.verify.heading);
  });

  it('sends signed-out visitors to log in', async () => {
    await harness.navigateByUrl('/trees');
    expect(page().textContent).toContain(en.login.heading);
  });
});
