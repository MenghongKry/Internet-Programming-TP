import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Booking } from '../generated/prisma/client.js';
import { CreateBookingDto } from './dto/create-booking.dto.js';

@Injectable()
export class BookingsService {
  constructor(private readonly prisma: PrismaService) {}

  findAll(): Promise<Booking[]> {
    return this.prisma.booking.findMany({ orderBy: { createdAt: 'desc' } });
  }

  // C1: everything in ONE interactive transaction, so if any step throws, nothing is saved.
  create(eventId: number, dto: CreateBookingDto): Promise<Booking> {
    return this.prisma.$transaction(async (tx) => {
      // a. 404 if the event does not exist
      const event = await tx.event.findUnique({ where: { id: eventId } });
      if (!event) throw new NotFoundException(`Event ${eventId} not found`);

      // b. Add the seats ONLY IF they still fit. The check is inside the UPDATE's WHERE,
      //    so PostgreSQL does the check and the write as one step on a locked row.
      //    A second request waits for the row, then re-checks against the new booked value.
      const { count } = await tx.event.updateMany({
        where: { id: eventId, booked: { lte: event.capacity - dto.seats } },
        data: { booked: { increment: dto.seats } },
      });

      // c. count 0 = the condition was false = not enough seats left
      if (count === 0) {
        const fresh = await tx.event.findUnique({ where: { id: eventId } });
        const left = fresh ? fresh.capacity - fresh.booked : 0;
        throw new ConflictException(`Only ${left} seat(s) left`);
      }

      // d. create and return the booking
      return tx.booking.create({ data: { ...dto, eventId } });
    });
  }

  // C2: 404 if missing; then delete the booking AND give its seats back, both or neither.
  async remove(id: number): Promise<void> {
    const booking = await this.prisma.booking.findUnique({ where: { id } });
    if (!booking) throw new NotFoundException(`Booking ${id} not found`);

    // The array form: Prisma sends both queries in one transaction.
    await this.prisma.$transaction([
      this.prisma.booking.delete({ where: { id } }),
      this.prisma.event.update({
        where: { id: booking.eventId },
        data: { booked: { decrement: booking.seats } },
      }),
    ]);
  }
}
