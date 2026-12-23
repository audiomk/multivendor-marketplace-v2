'use client'
import { Control } from 'react-hook-form'
import {
  FormControl, FormField, FormItem, FormLabel, FormMessage,
} from '@/components/ui/form'
import { IProductInput } from '@/types'

export default function ConditionField({ control }: { control: Control<IProductInput> }) {
  return (
    <FormField
      control={control}
      name='condition'
      render={({ field }) => (
        <FormItem className='w-full'>
          <FormLabel>Condition</FormLabel>
          <FormControl>
            <select
              {...field}
              value={field.value || ''}
              className='w-full rounded-md border bg-background px-3 py-2 text-sm'
            >
              <option value=''>Not stated</option>
              <option value='new'>New</option>
              <option value='used'>Used</option>
            </select>
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  )
}
