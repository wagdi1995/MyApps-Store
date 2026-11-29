#!/usr/bin/env node
/**
 * Dependency-free validation for the public MyApps-Store catalog.
 * Run with: node scripts/validate-catalog.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const errors = [];
const warnings = [];

function readJson(relativePath) {
  const file = path.join(root, relativePath);
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    errors.push(`${relativePath}: ${err.message}`);
    return null;
  }
}

const apps = readJson('apps.json');
const categories = readJson('categories.json');
const schema = readJson('schema/apps.schema.json');

if (schema && schema.$schema !== 'https://json-schema.org/draft/2020-12/schema') {
  warnings.push('schema/apps.schema.json does not declare JSON Schema draft 2020-12');
}

if (apps) {
  if (apps.schema_version !== '1.0.0') errors.push('apps.json: schema_version must be "1.0.0"');
  if (!Array.isArray(apps.applications)) {
    errors.push('apps.json: applications must be an array');
  } else {
    const ids = new Set();
    const packages = new Set();
    const required = [
      'id',
      'name',
      'package_name',
      'description',
      'developer',
      'category',
      'icon_url',
      'screenshots',
      'version_name',
      'version_code',
      'apk_url',
      'release_url',
      'apk_size',
      'sha256',
      'min_sdk',
      'changelog',
      'status',
      'created_at',
      'updated_at',
      'published_at',
    ];

    for (const [index, app] of apps.applications.entries()) {
      const label = app?.package_name || `applications[${index}]`;
      if (!app || typeof app !== 'object') {
        errors.push(`${label}: entry must be an object`);
        continue;
      }
      for (const field of required) {
        if (!(field in app)) errors.push(`${label}: missing required field "${field}"`);
      }
      if (!/^app_[a-f0-9]{12}$/.test(String(app.id || ''))) {
        errors.push(`${label}: id must match ^app_[a-f0-9]{12}$`);
      }
      if (!/^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)+$/.test(String(app.package_name || ''))) {
        errors.push(`${label}: invalid package_name`);
      }
      if (!/^[a-f0-9]{64}$/.test(String(app.sha256 || ''))) {
        errors.push(`${label}: sha256 must be 64 lowercase hex characters`);
      }
      if (!Number.isInteger(app.version_code) || app.version_code < 1) {
        errors.push(`${label}: version_code must be a positive integer`);
      }
      if (!Number.isInteger(app.apk_size) || app.apk_size < 1) {
        errors.push(`${label}: apk_size must be a positive integer`);
      }
      if (!['published', 'unpublished', 'archived', 'draft'].includes(app.status)) {
        errors.push(`${label}: invalid status "${app.status}"`);
      }
      if (ids.has(app.id)) errors.push(`${label}: duplicate id ${app.id}`);
      if (packages.has(app.package_name)) errors.push(`${label}: duplicate package_name ${app.package_name}`);
      ids.add(app.id);
      packages.add(app.package_name);

      if (!Array.isArray(app.screenshots)) {
        errors.push(`${label}: screenshots must be an array`);
      }
      if (app.versions !== undefined) {
        if (!Array.isArray(app.versions)) {
          errors.push(`${label}: versions must be an array`);
        } else {
          const seen = new Set();
          for (const version of app.versions) {
            const key = `${version.version_code}:${version.sha256}`;
            if (seen.has(key)) warnings.push(`${label}: duplicate version entry ${key}`);
            seen.add(key);
            if (!/^[a-f0-9]{64}$/.test(String(version.sha256 || ''))) {
              errors.push(`${label}: version ${version.version_code} has an invalid sha256`);
            }
          }
          if (app.version_code && !app.versions.some((v) => v.version_code === app.version_code)) {
            warnings.push(`${label}: current version_code ${app.version_code} is not present in versions[]`);
          }
        }
      }
    }
  }
}

if (categories && Array.isArray(categories.categories)) {
  const ids = new Set();
  for (const category of categories.categories) {
    if (!category?.id) errors.push('categories.json: category without id');
    if (ids.has(category?.id)) errors.push(`categories.json: duplicate category id ${category.id}`);
    ids.add(category?.id);
  }
  if (apps && Array.isArray(apps.applications)) {
    for (const app of apps.applications) {
      if (app?.category && !ids.has(app.category)) {
        warnings.push(`${app.package_name}: category "${app.category}" is not listed in categories.json`);
      }
    }
  }
} else {
  errors.push('categories.json: categories must be an array');
}

if (warnings.length) {
  console.warn(`Catalog warnings (${warnings.length}):`);
  for (const warning of warnings) console.warn(`  - ${warning}`);
}

if (errors.length) {
  console.error(`Catalog validation failed (${errors.length}):`);
  for (const error of errors) console.error(`  - ${error}`);
  process.exit(1);
}

console.log(`Catalog OK: ${apps?.applications?.length || 0} application(s), ${categories?.categories?.length || 0} categories.`);
