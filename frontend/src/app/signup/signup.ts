import { Component, inject } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../services/auth.service';

@Component({
  selector: 'app-signup',
  templateUrl: './signup.html',
  styleUrls: ['./signup.css'],
  imports: [FormsModule, RouterLink]
})
export class SignupComponent {
  private authService = inject(AuthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  user = { name: '', email: '', password: '' };
  errorMessage = '';
  loading = false;

  signup(): void {
    this.loading = true;
    this.errorMessage = '';
    this.authService.register(this.user).subscribe({
      next: () => this.router.navigateByUrl(this.returnUrl()),
      error: (error) => {
        this.loading = false;
        this.errorMessage = error.error?.error ?? 'Could not reach the server. Please try again.';
      }
    });
  }

  hasLetter = () => /[A-Za-z]/.test(this.user.password);
  hasDigit = () => /\d/.test(this.user.password);

  // only allow redirects to pages inside this app
  private returnUrl(): string {
    const url = this.route.snapshot.queryParamMap.get('returnUrl');
    return url && url.startsWith('/') && !url.startsWith('//') ? url : '/';
  }
}
