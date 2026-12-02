import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { PARTNER_LOGO_STORAGE } from '@modules/partners/constants/partners.constants';
import { PartnerMapper } from '@modules/partners/mapper/partner.mapper';
import { PartnerLogoProcessor } from '@modules/partners/processor/partner-logo.processor';
import { PartnersRepository } from '@modules/partners/repository/partners.repository';
import { PartnersService } from '@modules/partners/service/partners.service';
import { PartnerLogoValidator } from '@modules/partners/validation/partner-logo.validator';
import { PartnerNotFoundException } from '@modules/partners/exception/partner-not-found.exception';
import { InvalidPartnerLogoException } from '@modules/partners/exception/invalid-partner-logo.exception';
import { FrontRevalidationClient } from '@modules/revalidation/resource/client/front-revalidation.client';

// ── Fixtures ──────────────────────────────────────────────────────────────────

const LOGO_BASE = 'https://api.example.com/api/uploads/partners';

const mockPartner = {
  id: 'partner_cuid_1',
  name: 'Sucatão',
  logoKey: 'old-key.webp',
  linkUrl: 'https://wa.me/5543999999999',
  displayOrder: 0,
  isActive: true,
  createdAt: new Date('2026-12-01'),
  updatedAt: new Date('2026-12-01'),
};

const inactivePartner = { ...mockPartner, id: 'partner_cuid_2', name: 'BCM', isActive: false };

const logoFile = { buffer: Buffer.from('raw-image'), size: 9 } as Express.Multer.File;
const normalizedLogo = Buffer.from('webp');

const mockRepo = {
  create: jest.fn(),
  findById: jest.fn(),
  findAll: jest.fn(),
  findActive: jest.fn(),
  update: jest.fn(),
  delete: jest.fn(),
};
const mockValidator = { validate: jest.fn() };
const mockProcessor = { normalize: jest.fn() };
const mockStorage = {
  save: jest.fn(),
  remove: jest.fn(),
  publicUrl: jest.fn((key: string) => `${LOGO_BASE}/${key}`),
};
const mockRevalidation = { revalidate: jest.fn() };

// ── Suite ─────────────────────────────────────────────────────────────────────

describe('PartnersService', () => {
  let service: PartnersService;

  beforeEach(async () => {
    jest.clearAllMocks();
    mockStorage.publicUrl.mockImplementation((key: string) => `${LOGO_BASE}/${key}`);
    mockValidator.validate.mockResolvedValue(undefined);
    mockProcessor.normalize.mockResolvedValue(normalizedLogo);
    mockStorage.save.mockResolvedValue('new-key.webp');
    mockStorage.remove.mockResolvedValue(undefined);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PartnersService,
        PartnerMapper,
        { provide: PartnersRepository, useValue: mockRepo },
        { provide: PartnerLogoValidator, useValue: mockValidator },
        { provide: PartnerLogoProcessor, useValue: mockProcessor },
        { provide: PARTNER_LOGO_STORAGE, useValue: mockStorage },
        { provide: FrontRevalidationClient, useValue: mockRevalidation },
      ],
    }).compile();

    service = module.get(PartnersService);
  });

  describe('findActive()', () => {
    it('returns the public shape with an absolute logo URL and no internal fields', async () => {
      mockRepo.findActive.mockResolvedValue([mockPartner]);

      const result = await service.findActive();

      expect(result).toEqual([
        {
          id: mockPartner.id,
          name: mockPartner.name,
          logoUrl: `${LOGO_BASE}/old-key.webp`,
          linkUrl: mockPartner.linkUrl,
        },
      ]);
      expect(result[0]).not.toHaveProperty('logoKey');
      expect(result[0]).not.toHaveProperty('isActive');
    });
  });

  describe('findAll()', () => {
    it('returns every partner with admin fields', async () => {
      mockRepo.findAll.mockResolvedValue([mockPartner, inactivePartner]);

      const result = await service.findAll();

      expect(result).toHaveLength(2);
      expect(result[1]).toMatchObject({ isActive: false, displayOrder: 0 });
    });
  });

  describe('findById()', () => {
    it('propagates not found', async () => {
      mockRepo.findById.mockRejectedValue(new PartnerNotFoundException());
      await expect(service.findById('missing')).rejects.toThrow(NotFoundException);
    });
  });

  describe('create()', () => {
    const dto = {
      name: '  <b>Sucatão</b> ',
      linkUrl: ' https://wa.me/5543999999999 ',
      displayOrder: 2,
    };

    it('validates, normalizes, stores the logo, saves sanitized data and revalidates', async () => {
      mockRepo.create.mockResolvedValue({ ...mockPartner, logoKey: 'new-key.webp' });

      const result = await service.create(dto, logoFile);

      expect(mockValidator.validate).toHaveBeenCalledWith(logoFile);
      expect(mockProcessor.normalize).toHaveBeenCalledWith(logoFile.buffer);
      expect(mockStorage.save).toHaveBeenCalledWith(normalizedLogo);
      expect(mockRepo.create).toHaveBeenCalledWith({
        name: 'Sucatão',
        linkUrl: 'https://wa.me/5543999999999',
        displayOrder: 2,
        isActive: undefined,
        logoKey: 'new-key.webp',
      });
      expect(mockRevalidation.revalidate).toHaveBeenCalledWith('partners');
      expect(result.logoUrl).toBe(`${LOGO_BASE}/new-key.webp`);
    });

    it('rejects a missing logo before touching storage', async () => {
      await expect(service.create(dto)).rejects.toThrow(InvalidPartnerLogoException);
      expect(mockStorage.save).not.toHaveBeenCalled();
      expect(mockRepo.create).not.toHaveBeenCalled();
    });

    it('does not store anything when the logo is invalid', async () => {
      mockValidator.validate.mockRejectedValue(new InvalidPartnerLogoException());

      await expect(service.create(dto, logoFile)).rejects.toThrow(BadRequestException);
      expect(mockStorage.save).not.toHaveBeenCalled();
      expect(mockRevalidation.revalidate).not.toHaveBeenCalled();
    });

    it('removes the stored logo when the DB write fails', async () => {
      mockRepo.create.mockRejectedValue(new Error('Connection refused'));

      await expect(service.create(dto, logoFile)).rejects.toThrow('Connection refused');
      expect(mockStorage.remove).toHaveBeenCalledWith('new-key.webp');
      expect(mockRevalidation.revalidate).not.toHaveBeenCalled();
    });
  });

  describe('update()', () => {
    it('updates fields only, keeping the current logo', async () => {
      mockRepo.findById.mockResolvedValue(mockPartner);
      mockRepo.update.mockResolvedValue({ ...mockPartner, isActive: false });

      await service.update(mockPartner.id, { isActive: false });

      expect(mockStorage.save).not.toHaveBeenCalled();
      expect(mockRepo.update).toHaveBeenCalledWith(mockPartner.id, {
        name: undefined,
        linkUrl: undefined,
        displayOrder: undefined,
        isActive: false,
        logoKey: undefined,
      });
      expect(mockStorage.remove).not.toHaveBeenCalled();
      expect(mockRevalidation.revalidate).toHaveBeenCalledWith('partners');
    });

    it('replaces the logo and removes the previous file after the DB commit', async () => {
      mockRepo.findById.mockResolvedValue(mockPartner);
      mockRepo.update.mockResolvedValue({ ...mockPartner, logoKey: 'new-key.webp' });

      const result = await service.update(mockPartner.id, {}, logoFile);

      expect(mockRepo.update).toHaveBeenCalledWith(
        mockPartner.id,
        expect.objectContaining({ logoKey: 'new-key.webp' }),
      );
      expect(mockStorage.remove).toHaveBeenCalledWith('old-key.webp');
      expect(mockStorage.remove).not.toHaveBeenCalledWith('new-key.webp');
      expect(result.logoUrl).toBe(`${LOGO_BASE}/new-key.webp`);
    });

    it('keeps the previous logo and drops the new one when the DB write fails', async () => {
      mockRepo.findById.mockResolvedValue(mockPartner);
      mockRepo.update.mockRejectedValue(new Error('Connection refused'));

      await expect(service.update(mockPartner.id, {}, logoFile)).rejects.toThrow();
      expect(mockStorage.remove).toHaveBeenCalledWith('new-key.webp');
      expect(mockStorage.remove).not.toHaveBeenCalledWith('old-key.webp');
    });

    it('throws not found without storing a logo', async () => {
      mockRepo.findById.mockRejectedValue(new PartnerNotFoundException());

      await expect(service.update('missing', {}, logoFile)).rejects.toThrow(NotFoundException);
      expect(mockStorage.save).not.toHaveBeenCalled();
    });
  });

  describe('delete()', () => {
    it('deletes the record, its logo file and revalidates', async () => {
      mockRepo.delete.mockResolvedValue(mockPartner);

      await service.delete(mockPartner.id);

      expect(mockStorage.remove).toHaveBeenCalledWith('old-key.webp');
      expect(mockRevalidation.revalidate).toHaveBeenCalledWith('partners');
    });

    it('propagates not found and leaves files alone', async () => {
      mockRepo.delete.mockRejectedValue(new PartnerNotFoundException());

      await expect(service.delete('missing')).rejects.toThrow(NotFoundException);
      expect(mockStorage.remove).not.toHaveBeenCalled();
    });
  });
});
