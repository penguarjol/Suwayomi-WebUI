/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Stack from '@mui/material/Stack';
import Chip from '@mui/material/Chip';
import IconButton from '@mui/material/IconButton';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import Button from '@mui/material/Button';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import FormControlLabel from '@mui/material/FormControlLabel';
import Checkbox from '@mui/material/Checkbox';
import DeleteIcon from '@mui/icons-material/Delete';
import LabelOutlinedIcon from '@mui/icons-material/LabelOutlined';
import TuneIcon from '@mui/icons-material/Tune';
import {
    UserCategory,
    createCategory,
    deleteCategory,
    getCategoryIdsForRef,
    listCategories,
    nextPosition,
    setRefCategories,
} from '@/features/library/services/UserCategories.ts';
import { makeToast } from '@/base/utils/Toast.ts';
import { getErrorMessage } from '@/lib/HelperFunctions.ts';
import { CatalogRef } from '@/features/catalog/CatalogRef.ts';

const ManageDialog = ({
    open,
    categories,
    onClose,
    onChanged,
}: {
    open: boolean;
    categories: UserCategory[];
    onClose: () => void;
    onChanged: () => void;
}) => {
    const { t } = useTranslation();
    const [name, setName] = useState('');

    const add = async () => {
        if (!name.trim()) return;
        try {
            await createCategory(name.trim(), nextPosition(categories));
            setName('');
            onChanged();
        } catch (e) {
            makeToast(t('category.error.label.create_failure'), 'error', getErrorMessage(e));
        }
    };

    const remove = async (id: string) => {
        try {
            await deleteCategory(id);
            onChanged();
        } catch (e) {
            makeToast(t('category.error.label.delete_failure'), 'error', getErrorMessage(e));
        }
    };

    return (
        <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs">
            <DialogTitle sx={{ fontWeight: 800 }}>{t('category.dialog.title.edit_category_other')}</DialogTitle>
            <DialogContent>
                <Stack sx={{ gap: 1, pt: 1 }}>
                    <Stack sx={{ flexDirection: 'row', gap: 1 }}>
                        <TextField
                            size="small"
                            fullWidth
                            label={t('category.dialog.title.new_category')}
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                        />
                        <Button variant="contained" onClick={add} sx={{ textTransform: 'none' }}>
                            {t('global.button.add')}
                        </Button>
                    </Stack>
                    {categories.map((category) => (
                        <Stack
                            key={category.id}
                            sx={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
                        >
                            <Typography>{category.name}</Typography>
                            <IconButton
                                size="small"
                                aria-label={t('global.button.delete')}
                                onClick={() => remove(category.id)}
                            >
                                <DeleteIcon fontSize="small" />
                            </IconButton>
                        </Stack>
                    ))}
                    {!categories.length && (
                        <Typography variant="body2" color="text.secondary">
                            {t('category.error.no_categories_found.label.info')}
                        </Typography>
                    )}
                </Stack>
            </DialogContent>
            <DialogActions>
                <Button onClick={onClose} sx={{ textTransform: 'none' }}>
                    {t('global.button.ok')}
                </Button>
            </DialogActions>
        </Dialog>
    );
};

/** Filter bar: All + each category + a manage button. */
export const CategoryBar = ({
    categories,
    selected,
    onSelect,
    onChanged,
}: {
    categories: UserCategory[];
    selected: string | null;
    onSelect: (id: string | null) => void;
    onChanged: () => void;
}) => {
    const { t } = useTranslation();
    const [manageOpen, setManageOpen] = useState(false);

    const manageDialog = (
        <ManageDialog
            open={manageOpen}
            categories={categories}
            onClose={() => setManageOpen(false)}
            onChanged={onChanged}
        />
    );

    if (!categories.length) {
        return (
            <>
                <Button
                    size="small"
                    startIcon={<TuneIcon />}
                    onClick={() => setManageOpen(true)}
                    sx={{ textTransform: 'none', mb: 1, opacity: 0.8 }}
                >
                    {t('category.title.category_other')}
                </Button>
                {manageDialog}
            </>
        );
    }

    return (
        <>
            <Stack sx={{ flexDirection: 'row', gap: 1, mb: 2, overflowX: 'auto', pb: 0.5, alignItems: 'center' }}>
                <Chip
                    label={t('global.label.all')}
                    color={selected === null ? 'primary' : 'default'}
                    onClick={() => onSelect(null)}
                    size="small"
                />
                {categories.map((category) => (
                    <Chip
                        key={category.id}
                        label={category.name}
                        color={selected === category.id ? 'primary' : 'default'}
                        onClick={() => onSelect(category.id)}
                        size="small"
                    />
                ))}
                <IconButton
                    size="small"
                    aria-label={t('category.dialog.title.edit_category_other')}
                    onClick={() => setManageOpen(true)}
                >
                    <TuneIcon fontSize="small" />
                </IconButton>
            </Stack>
            {manageDialog}
        </>
    );
};

/** Checkbox list of categories for one catalog entry. Controlled by the caller. */
export const AssignCategoriesDialog = ({
    open,
    entryRef,
    categories,
    onClose,
    onChanged,
}: {
    open: boolean;
    entryRef: CatalogRef;
    categories: UserCategory[];
    onClose: () => void;
    onChanged?: () => void;
}) => {
    const { t } = useTranslation();
    const [selected, setSelected] = useState<Set<string>>(new Set());

    useEffect(() => {
        if (!open) return;
        getCategoryIdsForRef(entryRef)
            .then((ids) => setSelected(new Set(ids)))
            .catch(() => setSelected(new Set()));
        // The ref is identified by these two fields; the object identity churns.
    }, [open, entryRef.sourceKind, entryRef.externalId]);

    const toggle = (id: string) =>
        setSelected((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });

    const save = async () => {
        try {
            await setRefCategories(entryRef, [...selected]);
            onClose();
            onChanged?.();
        } catch (e) {
            makeToast(t('manga.action.category.label.error_other'), 'error', getErrorMessage(e));
        }
    };

    return (
        <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs">
            <DialogTitle sx={{ fontWeight: 800 }}>{t('category.title.set_categories')}</DialogTitle>
            <DialogContent>
                {categories.length ? (
                    <Stack>
                        {categories.map((category) => (
                            <FormControlLabel
                                key={category.id}
                                control={
                                    <Checkbox
                                        checked={selected.has(category.id)}
                                        onChange={() => toggle(category.id)}
                                    />
                                }
                                label={category.name}
                            />
                        ))}
                    </Stack>
                ) : (
                    <Typography variant="body2" color="text.secondary">
                        {t('category.error.no_categories_found.label.info')}
                    </Typography>
                )}
            </DialogContent>
            <DialogActions>
                <Button onClick={onClose} sx={{ textTransform: 'none' }}>
                    {t('global.button.cancel')}
                </Button>
                <Button variant="contained" onClick={save} disabled={!categories.length} sx={{ textTransform: 'none' }}>
                    {t('global.button.save')}
                </Button>
            </DialogActions>
        </Dialog>
    );
};

/** Per-entry "assign to categories" overlay button. Any format, keyed by ref. */
export const AssignCategoriesButton = ({
    entryRef,
    categories,
    onChanged,
}: {
    entryRef: CatalogRef;
    categories: UserCategory[];
    onChanged?: () => void;
}) => {
    const { t } = useTranslation();
    const [open, setOpen] = useState(false);

    return (
        <>
            <IconButton
                size="small"
                aria-label={t('category.title.set_categories')}
                onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setOpen(true);
                }}
                sx={{
                    position: 'absolute',
                    top: 6,
                    left: 6,
                    color: '#fff',
                    backgroundColor: 'rgba(0,0,0,0.45)',
                    backdropFilter: 'blur(6px)',
                    '&:hover': { backgroundColor: 'rgba(0,0,0,0.65)' },
                }}
            >
                <LabelOutlinedIcon fontSize="small" />
            </IconButton>
            <AssignCategoriesDialog
                open={open}
                entryRef={entryRef}
                categories={categories}
                onClose={() => setOpen(false)}
                onChanged={onChanged}
            />
        </>
    );
};

export const useUserCategories = () => {
    const [categories, setCategories] = useState<UserCategory[]>([]);
    const refresh = () =>
        listCategories()
            .then(setCategories)
            .catch(() => setCategories([]));
    useEffect(() => {
        refresh();
    }, []);
    return { categories, refresh };
};
