import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { TokenService } from './token.service';

@Module({
  imports: [
    JwtModule.registerAsync({
      useFactory: () => {
        const secret = process.env.JWT_SECRET;
        if (!secret) throw new Error('JWT_SECRET não definido no .env');
        return { secret, signOptions: { expiresIn: '15m' } };
      },
    }),
  ],
  controllers: [
    // 👇 Tarefa 7: registre aqui o seu AuthController
  ],
  providers: [
    TokenService,
    // 👇 Tarefa 7: registre aqui o seu AuthService
  ],
  exports: [TokenService],
})
export class AuthModule {}
