// Copyright (c) 2026 Henrik Juhl. All rights reserved.
namespace Club.Domain.Services;

public interface IBookingService
{
    Result CanBook(MemberId member);
}
