import { applyDecorators } from '@nestjs/common';
import { ApiProperty } from '@nestjs/swagger';
import { registerDecorator, type ValidationOptions } from 'class-validator';

/** Positive decimal string ("12", "12.5", "12.50"), never zero. */
export function isPositiveMoney(value: unknown, maxDecimals = 4): boolean {
  if (typeof value !== 'string') return false;
  const pattern = new RegExp(`^[0-9]{1,15}([.][0-9]{1,${maxDecimals}})?$`);
  return pattern.test(value) && /[1-9]/.test(value);
}

export function IsPositiveMoney(
  maxDecimals = 4,
  options?: ValidationOptions,
): PropertyDecorator {
  return (target, propertyKey) => {
    registerDecorator({
      name: 'isPositiveMoney',
      target: target.constructor,
      propertyName: propertyKey as string,
      options: {
        message: 'Informe um valor maior que zero.',
        ...options,
      },
      validator: {
        validate: (value: unknown) => isPositiveMoney(value, maxDecimals),
      },
    });
  };
}

export function PositiveMoneyField(
  example: string,
  maxDecimals = 4,
): PropertyDecorator {
  return applyDecorators(
    ApiProperty({ example }),
    IsPositiveMoney(maxDecimals),
  );
}
