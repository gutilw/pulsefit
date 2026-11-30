import { z } from 'zod';

export const perfilSchema = z.enum(['ALUNO', 'INSTRUTOR', 'RECEPCAO', 'ADMIN']);
export type Perfil = z.infer<typeof perfilSchema>;

/** O que o app ENVIA para fazer login (POST /auth/login). */
export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email('E-mail inválido')),
  senha: z.string().min(1, 'Informe a senha'),
});
export type Login = z.infer<typeof loginSchema>;

/** Dados do usuário que podem ser mostrados (NUNCA inclui a senha). */
export const usuarioPublicoSchema = z.object({
  id: z.uuid(),
  email: z.email(),
  perfil: perfilSchema,
});
export type UsuarioPublico = z.infer<typeof usuarioPublicoSchema>;

/** O que a API DEVOLVE quando o login dá certo. */
export const loginRespostaSchema = z.object({
  accessToken: z.string().min(1),
  usuario: usuarioPublicoSchema,
});
export type LoginResposta = z.infer<typeof loginRespostaSchema>;
