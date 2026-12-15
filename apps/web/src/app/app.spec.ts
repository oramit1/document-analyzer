import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { App } from './app';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
  });

  it('renders the sidebar with the chats from the API', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    TestBed.inject(HttpTestingController)
      .expectOne('/api/chats')
      .flush([{ id: 'c1', title: 'report.pdf', createdAt: '', updatedAt: '' }]);
    // The store awaits the response in a promise; let it settle before rendering.
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('.new-chat')?.textContent).toContain('New chat');
    expect(element.querySelector('.chat-link')?.textContent).toContain('report.pdf');
  });

  it('toggles the sidebar for small screens', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    TestBed.inject(HttpTestingController).expectOne('/api/chats').flush([]);
    const element = fixture.nativeElement as HTMLElement;

    element.querySelector<HTMLButtonElement>('.topbar__toggle')?.click();
    await fixture.whenStable();

    expect(element.querySelector('.shell')?.classList).toContain('shell--sidebar-open');
    expect(element.querySelector('.topbar__toggle')?.getAttribute('aria-expanded')).toBe('true');
  });
});
