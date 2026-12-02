import { Test, TestingModule } from '@nestjs/testing';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '@common/decorators/roles.decorator';
import { IS_PUBLIC_KEY } from '@common/decorators/public.decorator';
import { Role } from '@common/types/enums';
import { PartnersController } from '@modules/partners/resource/partners.controller';
import { PartnersService } from '@modules/partners/service/partners.service';

const partner = {
  id: 'partner_cuid_1',
  name: 'Sucatão',
  logoUrl: 'https://api.example.com/api/uploads/partners/a.webp',
  linkUrl: 'https://wa.me/5543999999999',
  displayOrder: 0,
  isActive: true,
  createdAt: new Date('2026-12-01'),
  updatedAt: new Date('2026-12-01'),
};

const mockService = {
  findActive: jest.fn(),
  findAll: jest.fn(),
  findById: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  delete: jest.fn(),
};

describe('PartnersController', () => {
  let controller: PartnersController;
  const reflector = new Reflector();

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [PartnersController],
      providers: [{ provide: PartnersService, useValue: mockService }],
    }).compile();
    controller = module.get(PartnersController);
  });

  it('listActive() is public and wraps the result in the envelope', async () => {
    mockService.findActive.mockResolvedValue([partner]);

    const result = await controller.listActive();

    expect(reflector.get(IS_PUBLIC_KEY, controller.listActive)).toBe(true);
    expect(result).toEqual({
      data: [partner],
      _links: { self: { href: '/partners/active' } },
    });
  });

  it.each(['listAll', 'findOne', 'create', 'update', 'remove'] as const)(
    '%s() is restricted to ADMIN',
    (method) => {
      expect(reflector.get(ROLES_KEY, controller[method])).toEqual([Role.ADMIN]);
      expect(reflector.get(IS_PUBLIC_KEY, controller[method])).toBeUndefined();
    },
  );

  it('create() forwards dto and file and returns HATEOAS links', async () => {
    const dto = { name: 'Sucatão', linkUrl: partner.linkUrl };
    const file = { buffer: Buffer.from('x') } as Express.Multer.File;
    mockService.create.mockResolvedValue(partner);

    const result = await controller.create(dto, file);

    expect(mockService.create).toHaveBeenCalledWith(dto, file);
    expect(result._links).toEqual({
      self: { href: '/partners/partner_cuid_1' },
      collection: { href: '/partners' },
    });
  });

  it('update() forwards an optional file', async () => {
    mockService.update.mockResolvedValue(partner);

    await controller.update(partner.id, { isActive: false });

    expect(mockService.update).toHaveBeenCalledWith(partner.id, { isActive: false }, undefined);
  });

  it('remove() delegates to the service', async () => {
    mockService.delete.mockResolvedValue(undefined);
    await expect(controller.remove(partner.id)).resolves.toBeUndefined();
    expect(mockService.delete).toHaveBeenCalledWith(partner.id);
  });
});
