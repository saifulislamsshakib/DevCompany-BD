import mongoose from 'mongoose';
import Company from '../models/Company.js';
import Job from '../models/Job.js';
import Notification from '../models/Notification.js';
import MonitoringLog from '../models/MonitoringLog.js';
import { COMPANY_CATEGORIES } from '../config/constants.js';
import { AppError } from '../middleware/errorHandler.js';
import { extractCompanyFromUrl } from '../services/companyExtractorService.js';
import { buildCompaniesWorkbookBuffer } from '../services/excelExportService.js';
import {
  buildCompanyFilter,
  buildCompanySort,
  extractHostname,
  extractLinkedInSlug,
  isValidObjectId,
  parsePagination,
  serializeCompany,
  validateCompanyPayload,
} from '../utils/companyHelpers.js';

const findOwnedCompanyOrThrow = async (id, userId) => {
  if (!isValidObjectId(id)) {
    throw new AppError(400, 'Invalid company ID.');
  }

  const company = await Company.findOne({ _id: id, userId });
  if (!company) {
    throw new AppError(404, 'Company not found.');
  }

  return company;
};

const findDuplicateCompany = async ({
  userId,
  companyName,
  website,
  linkedinUrl,
  excludeId = null,
}) => {
  const existingCompanies = await Company.find(
    { userId },
    'companyName website linkedinUrl'
  );

  const targetName = companyName ? companyName.trim().toLowerCase() : '';
  const targetHost = extractHostname(website);
  const targetSlug = extractLinkedInSlug(linkedinUrl);

  for (const existing of existingCompanies) {
    if (excludeId && existing._id.toString() === excludeId.toString()) {
      continue;
    }

    if (targetSlug && extractLinkedInSlug(existing.linkedinUrl) === targetSlug) {
      return { field: 'linkedinUrl', existing };
    }

    if (targetHost && extractHostname(existing.website) === targetHost) {
      return { field: 'website', existing };
    }

    if (targetName && existing.companyName.trim().toLowerCase() === targetName) {
      return { field: 'companyName', existing };
    }
  }

  return null;
};

export const getCategories = (req, res) =>
  res.status(200).json({ categories: COMPANY_CATEGORIES });

export const extractCompanyPreview = async (req, res, next) => {
  try {
    const result = await extractCompanyFromUrl(req.body?.url);

    const duplicate = await findDuplicateCompany({
      userId: req.user._id,
      companyName: result.extracted.companyName,
      website: result.extracted.website,
      linkedinUrl: result.extracted.linkedinUrl,
    });

    return res.status(200).json({
      ...result,
      existingDuplicate: duplicate
        ? {
            id: duplicate.existing._id.toString(),
            companyName: duplicate.existing.companyName,
            matchedField: duplicate.field,
          }
        : null,
    });
  } catch (err) {
    return next(err);
  }
};

export const listCompanies = async (req, res, next) => {
  try {
    const filter = buildCompanyFilter(req.user._id, req.query);
    const sort = buildCompanySort(req.query);
    const { page, limit, skip } = parsePagination(req.query);

    const [companies, total] = await Promise.all([
      Company.find(filter).sort(sort).skip(skip).limit(limit),
      Company.countDocuments(filter),
    ]);

    return res.status(200).json({
      companies: companies.map(serializeCompany),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
      categories: COMPANY_CATEGORIES,
    });
  } catch (err) {
    return next(err);
  }
};

export const getCompanyById = async (req, res, next) => {
  try {
    const company = await findOwnedCompanyOrThrow(req.params.id, req.user._id);
    return res.status(200).json({
      company: serializeCompany(company),
    });
  } catch (err) {
    return next(err);
  }
};

export const createCompany = async (req, res, next) => {
  try {
    const { isValid, errors, data } = validateCompanyPayload(req.body, { partial: false });
    if (!isValid) {
      return next(new AppError(400, errors[0], { errors }));
    }

    const duplicate = await findDuplicateCompany({
      userId: req.user._id,
      companyName: data.companyName,
      website: data.website,
      linkedinUrl: data.linkedinUrl,
    });

    if (duplicate) {
      return next(
        new AppError(
          409,
          `A matching company ("${duplicate.existing.companyName}") already exists in your directory.`,
          {
            duplicateField: duplicate.field,
            existingCompanyId: duplicate.existing._id.toString(),
          }
        )
      );
    }

    const company = await Company.create({
      ...data,
      userId: req.user._id,
      ...(data.monitoringEnabled ? { nextMonitoringAt: new Date() } : {}),
    });

    return res.status(201).json({
      message: 'Company added to your directory.',
      company: serializeCompany(company),
    });
  } catch (err) {
    return next(err);
  }
};

export const updateCompany = async (req, res, next) => {
  try {
    const company = await findOwnedCompanyOrThrow(req.params.id, req.user._id);

    const { isValid, errors, data } = validateCompanyPayload(req.body, { partial: true });
    if (!isValid) {
      return next(new AppError(400, errors[0], { errors }));
    }

    if (Object.keys(data).length === 0) {
      return next(new AppError(400, 'No valid fields provided for update.'));
    }

    const nextValues = {
      companyName: data.companyName ?? company.companyName,
      website: data.website ?? company.website,
      linkedinUrl: data.linkedinUrl ?? company.linkedinUrl,
    };

    const duplicate = await findDuplicateCompany({
      userId: req.user._id,
      ...nextValues,
      excludeId: company._id,
    });

    if (duplicate) {
      return next(
        new AppError(
          409,
          `Another company ("${duplicate.existing.companyName}") already uses this ${duplicate.field}.`,
          {
            duplicateField: duplicate.field,
            existingCompanyId: duplicate.existing._id.toString(),
          }
        )
      );
    }

    Object.assign(company, data);
    if (data.monitoringEnabled && !company.nextMonitoringAt) {
      company.nextMonitoringAt = new Date();
    }
    await company.save();

    return res.status(200).json({
      message: 'Company updated successfully.',
      company: serializeCompany(company),
    });
  } catch (err) {
    return next(err);
  }
};

export const toggleFavorite = async (req, res, next) => {
  try {
    const company = await findOwnedCompanyOrThrow(req.params.id, req.user._id);

    if (req.body?.isFavorite !== undefined) {
      if (typeof req.body.isFavorite !== 'boolean') {
        return next(new AppError(400, 'isFavorite must be a boolean.'));
      }
      company.isFavorite = req.body.isFavorite;
    } else {
      company.isFavorite = !company.isFavorite;
    }

    await company.save();

    return res.status(200).json({
      message: company.isFavorite ? 'Added to favourites.' : 'Removed from favourites.',
      company: serializeCompany(company),
    });
  } catch (err) {
    return next(err);
  }
};

export const updateCheckStatus = async (req, res, next) => {
  try {
    const company = await findOwnedCompanyOrThrow(req.params.id, req.user._id);

    if (req.body?.lastCheckedAt === null) {
      company.lastCheckedAt = null;
    } else if (req.body?.lastCheckedAt !== undefined) {
      const parsedDate = new Date(req.body.lastCheckedAt);
      if (Number.isNaN(parsedDate.getTime())) {
        return next(new AppError(400, 'lastCheckedAt must be a valid date or null.'));
      }
      company.lastCheckedAt = parsedDate;
    } else {
      company.lastCheckedAt = new Date();
    }

    await company.save();

    return res.status(200).json({
      message: company.lastCheckedAt
        ? 'Marked company as checked.'
        : 'Cleared check date.',
      company: serializeCompany(company),
    });
  } catch (err) {
    return next(err);
  }
};

export const deleteCompany = async (req, res, next) => {
  try {
    const company = await findOwnedCompanyOrThrow(req.params.id, req.user._id);
    await company.deleteOne();

    if (mongoose.connection.readyState === 1) {
      await Promise.all([
        Job.deleteMany({ companyId: company._id, userId: req.user._id }),
        Notification.deleteMany({ companyId: company._id, userId: req.user._id }),
        MonitoringLog.deleteMany({ companyId: company._id, userId: req.user._id }),
      ]);
    }

    return res.status(200).json({
      message: 'Company removed from your directory.',
      deletedId: company._id.toString(),
    });
  } catch (err) {
    return next(err);
  }
};

export const exportCompanies = async (req, res, next) => {
  try {
    const filter = buildCompanyFilter(req.user._id, req.query);
    const sort = buildCompanySort(req.query);

    const companies = await Company.find(filter).sort(sort);
    const buffer = buildCompaniesWorkbookBuffer(companies);
    const dateStamp = new Date().toISOString().slice(0, 10);

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="devcompany-bd-companies-${dateStamp}.xlsx"`
    );

    return res.status(200).send(buffer);
  } catch (err) {
    return next(err);
  }
};
