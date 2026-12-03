import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { PUBLIC_API_BASE_URL } from '../../shop/core/commerce.models';
import { AdoptionApiService } from './adoption-api.service';
import { AdoptableCat, AdoptionApplicationV2 } from './adoption.models';

describe('AdoptionApiService', () => {
  it('gets the public adoptable cats collection', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const service = TestBed.inject(AdoptionApiService);
    const http = TestBed.inject(HttpTestingController);
    const cats: AdoptableCat[] = [
      {
        id: 'cat-1',
        name: 'Bianca',
        sex: 'FEMALE',
        birthDate: '2024-03-10',
        shortDescription: 'Dulce y compañera.',
        imageUrl: 'https://example.test/bianca.jpg',
        status: 'AVAILABLE',
      },
    ];

    service.getAdoptableCats().subscribe((response) => expect(response).toEqual(cats));
    const request = http.expectOne(`${PUBLIC_API_BASE_URL}/adoptions/cats`);
    expect(request.request.method).toBe('GET');
    request.flush(cats);
    http.verify();
  });

  it('posts only the application contract to the public adoption endpoint', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const service = TestBed.inject(AdoptionApiService);
    const http = TestBed.inject(HttpTestingController);
    const application: AdoptionApplicationV2 = {
      adoptableCatId: '58c76368-4888-456f-8d1d-172168ec30ac',
      applicant: { fullName: 'Ana Pérez', email: 'ana@example.com', phone: '2494000000' },
      submissionId: 'acff8a76-3054-4d44-9dbf-131024fc1864',
      conditionsVersion: '2026-12',
      answers: { age: '31' },
      website: '',
    };

    service.submit(application).subscribe((response) => expect(response.success).toBe(true));
    const request = http.expectOne(`${PUBLIC_API_BASE_URL}/adoptions/applications`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(application);
    expect(request.request.body.to).toBeUndefined();
    expect(request.request.body.subject).toBeUndefined();
    request.flush({ success: true });
    http.verify();
  });
});
