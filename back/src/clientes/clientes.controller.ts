import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Post,
  Put,
  UseGuards,
} from "@nestjs/common";
import { AuthorizationGuard } from "../authTest/authorization.guard";
import { ClientesService } from "./clientes.service";
import { ClienteSub } from "./cliente-sub.decorator";
import { GuardarPerfilDto, PerfilResponse } from "./dto/perfil.dto";
import { DireccionResponse, GuardarDireccionDto } from "./dto/direccion.dto";

/**
 * Endpoints del cliente (C1-C6). Solo exigen un token válido (D9); el dueño sale siempre
 * del token (`@ClienteSub`), nunca del cuerpo ni de la URL.
 */
@UseGuards(AuthorizationGuard)
@Controller("cliente")
export class ClientesController {
  constructor(private readonly clientesService: ClientesService) {}

  @Get("perfil")
  obtenerPerfil(@ClienteSub() sub: string): Promise<PerfilResponse> {
    return this.clientesService.obtenerPerfil(sub);
  }

  @Put("perfil")
  guardarPerfil(
    @ClienteSub() sub: string,
    @Body() dto: GuardarPerfilDto
  ): Promise<PerfilResponse> {
    return this.clientesService.guardarPerfil(sub, dto);
  }

  @Get("direcciones")
  listarDirecciones(@ClienteSub() sub: string): Promise<DireccionResponse[]> {
    return this.clientesService.listarDirecciones(sub);
  }

  @Post("direcciones")
  crearDireccion(
    @ClienteSub() sub: string,
    @Body() dto: GuardarDireccionDto
  ): Promise<DireccionResponse> {
    return this.clientesService.crearDireccion(sub, dto);
  }

  @Put("direcciones/:id")
  actualizarDireccion(
    @ClienteSub() sub: string,
    @Param("id", ParseIntPipe) id: number,
    @Body() dto: GuardarDireccionDto
  ): Promise<DireccionResponse> {
    return this.clientesService.actualizarDireccion(sub, id, dto);
  }

  @Delete("direcciones/:id")
  @HttpCode(HttpStatus.NO_CONTENT)
  eliminarDireccion(
    @ClienteSub() sub: string,
    @Param("id", ParseIntPipe) id: number
  ): Promise<void> {
    return this.clientesService.eliminarDireccion(sub, id);
  }
}
