import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { loginSchema, type Login } from '@pulsefit/contracts';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { AuthService } from './auth.service';
import { Publico } from './permissoes.decorators';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Publico()
  @Post('login')
  @HttpCode(200)
  login(@Body(new ZodValidationPipe(loginSchema)) dados: Login) {
    return this.authService.login(dados);
  }
}
